import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WhisperContext } from 'whisper.rn/index';

/** Loaded on first use, so the app still opens where whisper.rn's native code is missing (Expo Go). */
function initWhisper(opts: { filePath: string }): Promise<WhisperContext> {
  try {
    return (require('whisper.rn/index') as typeof import('whisper.rn/index')).initWhisper(opts);
  } catch {
    return Promise.reject(new Error('Speech recognition needs the Companion app (it isn’t available in Expo Go).'));
  }
}
import type { ListenOptions, VoiceInput, VoiceState } from './types';

/**
 * On-device speech-to-text with whisper.cpp (via whisper.rn). Its model is downloaded during
 * onboarding (see lib/models), in the background if the user prefers.
 * Audio is captured as 16 kHz mono 16-bit PCM by expo-audio's stream API and written to a WAV
 * file, which whisper.cpp transcribes locally. No audio leaves the phone.
 *
 * Hands-free mode watches the live stream's loudness: once the speaker has talked and then
 * stays quiet for QUIET_MS (relative to a running estimate of the room's noise), the turn ends.
 */
/**
 * The compressed (5-bit) base English model: ~57 MB instead of 142 MB, nearly the same accuracy,
 * and faster on phones. Phones that already have the old full-size model keep using it until
 * the compressed one has downloaded (in the background), then the old one is deleted.
 */
const MODEL_NAME = 'ggml-base.en-q5_1.bin';
const OLD_MODEL_NAME = 'ggml-base.en.bin';
const MODEL_URL = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${MODEL_NAME}`;
/**
 * Speed: one greedy pass per phrase, without Whisper's slower retries at higher temperatures.
 * (Whisper processes a full 30 s window per call, so dictation sends fewer, longer phrases.)
 */
const FAST: Record<string, unknown> = { language: 'en', bestOf: 1, temperatureInc: 0 };
const QUIET_MS = 1200;
/** with nothing said for this long, report idle so the caller can restart with a fresh file */
const IDLE_MS = 20000;
/** cap one turn's length */
const MAX_TURN_MS = 45000;

let ctxPromise: Promise<WhisperContext> | null = null;

const exists = (name: string) => {
  try {
    return new File(Paths.document, name).exists;
  } catch {
    return false;
  }
};

/** A voice model is on the phone (the compressed one, or the older full-size one). */
export function whisperModelReady(): boolean {
  return exists(MODEL_NAME) || exists(OLD_MODEL_NAME);
}

/** The phone has only the older full-size model: fetch the compressed one when convenient. */
export function whisperUpgradeNeeded(): boolean {
  return !exists(MODEL_NAME) && exists(OLD_MODEL_NAME);
}

/**
 * ~57 MB, one-time download, with progress (0..1). It lands under a temporary name and is
 * renamed only when complete, so a half-finished download is never mistaken for the model.
 */
export async function downloadWhisperModel(onProgress?: (p: number) => void): Promise<void> {
  if (exists(MODEL_NAME)) return onProgress?.(1);
  const part = new File(Paths.document, `${MODEL_NAME}.part`);
  await File.downloadFileAsync(MODEL_URL, part, {
    idempotent: true,
    onProgress: ({ bytesWritten, totalBytes }) => totalBytes > 0 && onProgress?.(bytesWritten / totalBytes),
  });
  part.rename(MODEL_NAME);
  onProgress?.(1);
  // switch to it, and free the space the old full-size model used
  if (exists(OLD_MODEL_NAME)) {
    const old = ctxPromise;
    ctxPromise = null;
    old?.then((c) => c.release()).catch(() => {});
    try {
      new File(Paths.document, OLD_MODEL_NAME).delete();
    } catch {}
  }
}

function getContext(): Promise<WhisperContext> {
  if (!ctxPromise) {
    const file = new File(Paths.document, exists(MODEL_NAME) ? MODEL_NAME : OLD_MODEL_NAME);
    ctxPromise = initWhisper({ filePath: file.uri }).catch((e: unknown) => {
      ctxPromise = null;
      throw e;
    });
  }
  return ctxPromise as Promise<WhisperContext>;
}

const cleanTranscript = (t: string) => t.replace(/\[[^\]]*\]|\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();

const WHISPER_RATE = 16000;

/**
 * Microphone permission, asking only when it isn't granted yet. On Android, asking again opens a
 * (hidden) system screen even when it's already granted, which reports the app as briefly gone to
 * the background, and that used to end hold-to-talk and hands-free the moment they started.
 */
export async function micAllowed(): Promise<boolean> {
  const now = await getRecordingPermissionsAsync().catch(() => null);
  if (now?.granted) return true;
  return (await requestRecordingPermissionsAsync()).granted;
}

/**
 * Gathers microphone audio as Whisper wants it: mono, 16 kHz, 16-bit. The microphone stream
 * often runs at another rate (48 kHz on many Android phones), so each buffer is mixed down and
 * resampled as it arrives. Audio goes straight to Whisper from memory: no WAV file in between
 * (the recorder's WAV files were being rejected as "invalid WAV file").
 */
export class PcmCollector {
  private parts: Int16Array[] = [];
  private samples = 0;

  add(buf: { data: ArrayBuffer; sampleRate: number; channels: number }) {
    const src = new Int16Array(buf.data);
    const ch = Math.max(1, buf.channels || 1);
    const rate = buf.sampleRate || WHISPER_RATE;
    const frames = Math.floor(src.length / ch);
    const outLen = Math.floor((frames * WHISPER_RATE) / rate);
    if (outLen <= 0) return;
    const out = new Int16Array(outLen);
    const step = rate / WHISPER_RATE;
    for (let i = 0; i < outLen; i++) {
      const pos = i * step;
      const a = Math.floor(pos);
      const b = Math.min(frames - 1, a + 1);
      const f = pos - a;
      let va = 0;
      let vb = 0;
      for (let c = 0; c < ch; c++) {
        va += src[a * ch + c];
        vb += src[b * ch + c];
      }
      out[i] = Math.round(((va * (1 - f) + vb * f) / ch));
    }
    this.parts.push(out);
    this.samples += outLen;
  }

  /** seconds of audio gathered */
  get seconds() {
    return this.samples / WHISPER_RATE;
  }

  /** Takes everything gathered so far (and starts afresh). */
  take(): ArrayBuffer {
    const all = new Int16Array(this.samples);
    let at = 0;
    for (const p of this.parts) {
      all.set(p, at);
      at += p.length;
    }
    this.parts = [];
    this.samples = 0;
    return all.buffer;
  }
}

/** Transcribes 16 kHz mono 16-bit audio with Whisper (talking and dictation). */
export async function transcribePcm(pcm: ArrayBuffer): Promise<string> {
  const ctx = await getContext();
  const { promise } = ctx.transcribeData(pcm, FAST);
  const { result } = await promise;
  return cleanTranscript(result);
}

interface Vad {
  on: boolean;
  heard: boolean;
  voiced: number;
  quietSince: number;
  startedAt: number;
  noise: number;
  fired: boolean;
}
const freshVad = (on: boolean): Vad => ({ on, heard: false, voiced: 0, quietSince: 0, startedAt: Date.now(), noise: 0.05, fired: false });

export const sttSupported = true;

export function useVoiceInput(): VoiceInput {
  const [state, setStateRaw] = useState<VoiceState>('idle');
  const stateRef = useRef<VoiceState>('idle');
  const setState = (s: VoiceState) => {
    stateRef.current = s;
    setStateRaw(s);
  };
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string>();
  const [modelReady, setModelReady] = useState(whisperModelReady());
  const lastLevelAt = useRef(0);
  const opts = useRef<ListenOptions>({});
  const vad = useRef<Vad>(freshVad(false));
  const pcm = useRef(new PcmCollector());

  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'int16',
    onBuffer: (buf) => {
      if (stateRef.current === 'listening') pcm.current.add(buf);
      const samples = new Int16Array(buf.data);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 4) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / Math.max(1, samples.length / 4)) / 32768;
      const lvl = Math.min(1, rms * 6);
      const now = Date.now();

      const v = vad.current;
      if (v.on && !v.fired && stateRef.current === 'listening') {
        const threshold = Math.max(0.12, v.noise * 3);
        if (lvl > threshold) {
          v.voiced += 1;
          if (v.voiced >= 2) v.heard = true;
          v.quietSince = 0;
        } else {
          v.voiced = 0;
          v.noise = v.noise * 0.96 + lvl * 0.04;
          if (v.heard) {
            if (!v.quietSince) v.quietSince = now;
            else if (now - v.quietSince > QUIET_MS) {
              v.fired = true;
              opts.current.onSpeechEnd?.();
            }
          }
        }
        if (!v.fired && !v.heard && now - v.startedAt > IDLE_MS) {
          v.fired = true;
          opts.current.onIdle?.();
        } else if (!v.fired && v.heard && now - v.startedAt > MAX_TURN_MS) {
          v.fired = true;
          opts.current.onSpeechEnd?.();
        }
      }

      if (now - lastLevelAt.current >= 100) {
        lastLevelAt.current = now;
        setLevel(lvl);
      }
    },
  });

  useEffect(() => {
    setModelReady(whisperModelReady());
    if (whisperModelReady()) getContext().catch(() => {});
  }, []);

  const start = useCallback(
    async (o: ListenOptions = {}) => {
      setError(undefined);
      if (!whisperModelReady()) {
        setError('Still getting my ears ready. The voice download will finish soon.');
        return false;
      }
      if (!(await micAllowed())) {
        setError('Microphone permission is needed to listen.');
        return false;
      }
      opts.current = o;
      vad.current = freshVad(!!(o.onSpeechEnd || o.onIdle));
      try {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        pcm.current.take();
        await stream.start();
      } catch (e) {
        setError((e as Error).message);
        return false;
      }
      setState('listening');
      return true;
    },
    [stream],
  );

  const watch = useCallback((o: ListenOptions) => {
    opts.current = o;
    const v = vad.current;
    v.on = !!(o.onSpeechEnd || o.onIdle);
    v.fired = false;
    // what was said before switching to hands-free still counts as speech
    v.startedAt = Date.now();
  }, []);

  /** Ends the recording; returns what was heard (16 kHz PCM) and leaves the audio session idle. */
  const endRecording = useCallback(async () => {
    vad.current.on = false;
    setLevel(0);
    try {
      stream.stop();
      await setAudioModeAsync({ allowsRecording: false });
    } catch {}
    const seconds = pcm.current.seconds;
    return { audio: pcm.current.take(), seconds };
  }, [stream]);

  const stop = useCallback(async () => {
    if (stateRef.current !== 'listening') return '';
    setState('transcribing');
    try {
      const rec = await endRecording();
      if (rec.seconds < 0.4) return '';
      return await transcribePcm(rec.audio);
    } catch (e) {
      setError((e as Error).message);
      return '';
    } finally {
      setState('idle');
    }
  }, [endRecording]);

  const cancel = useCallback(async () => {
    if (stateRef.current !== 'listening') return;
    setState('idle');
    await endRecording();
  }, [endRecording]);

  return { available: true, modelReady, state, level, error, start, watch, stop, cancel };
}
