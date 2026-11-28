import { setAudioModeAsync, useAudioStream } from 'expo-audio';
import { useCallback, useRef, useState } from 'react';
import { micAllowed, PcmCollector, transcribePcm, whisperModelReady } from './stt.native';
import type { Dictation, DictationState } from './dictation.types';

export type { Dictation } from './dictation.types';

/**
 * Long-form dictation with Whisper, on the phone. Speech is gathered in chunks (in memory, as
 * 16 kHz audio): at each natural pause (or every ~15 s of non-stop talk) the chunk is handed to
 * Whisper while listening carries on into the next one, so the words appear a sentence at a time.
 */
/**
 * Whisper spends about the same time on any phrase up to 30 s (it pads every call to a 30 s
 * window), so fewer, longer phrases are much faster overall: a phrase ends at a pause once
 * there are 5 s of it, and always by 25 s (safely inside the window).
 */
const PAUSE_MS = 650;
const MIN_CHUNK_MS = 5000;
const MAX_CHUNK_MS = 25000;

export function useDictation(): Dictation {
  const [state, setStateRaw] = useState<DictationState>('idle');
  const stateRef = useRef<DictationState>('idle');
  const setState = (s: DictationState) => {
    stateRef.current = s;
    setStateRaw(s);
  };
  const [segments, setSegments] = useState<string[]>([]);
  const [level, setLevel] = useState(0);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string>();
  const vad = useRef({ heard: false, lastVoice: 0, chunkStart: 0, noise: 0.05, cutting: false });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const lastLevel = useRef(0);
  const pcm = useRef(new PcmCollector());

  // each finished chunk is transcribed in order, while the next one is gathered
  const transcribe = (audio: ArrayBuffer) => {
    setPending((n) => n + 1);
    queue.current = queue.current.then(async () => {
      try {
        const text = await transcribePcm(audio);
        if (text) setSegments((s) => [...s, text]);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPending((n) => n - 1);
      }
    });
  };

  /** Ends the current chunk: hands it to Whisper if something was said in it. */
  const cut = () => {
    const v = vad.current;
    const seconds = pcm.current.seconds;
    const audio = pcm.current.take();
    v.chunkStart = Date.now();
    // a chunk with no speech in it is just room noise: skip it
    if (v.heard && seconds > 0.5) transcribe(audio);
    v.heard = false;
  };

  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'int16',
    onBuffer: (buf) => {
      if (stateRef.current !== 'listening') return;
      pcm.current.add(buf);
      const samples = new Int16Array(buf.data);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 4) sum += samples[i] * samples[i];
      const lvl = Math.min(1, (Math.sqrt(sum / Math.max(1, samples.length / 4)) / 32768) * 6);
      const now = Date.now();
      const v = vad.current;
      if (lvl > Math.max(0.12, v.noise * 3)) {
        v.heard = true;
        v.lastVoice = now;
      } else v.noise = v.noise * 0.96 + lvl * 0.04;
      const long = now - v.chunkStart;
      if (v.heard && ((now - v.lastVoice > PAUSE_MS && long > MIN_CHUNK_MS) || long > MAX_CHUNK_MS)) cut();
      if (now - lastLevel.current > 90) {
        lastLevel.current = now;
        setLevel(lvl);
      }
    },
  });

  const start = useCallback(async () => {
    setError(undefined);
    if (!whisperModelReady()) {
      setError('Still getting my ears ready. The voice download will finish soon.');
      return false;
    }
    if (!(await micAllowed())) {
      setError('Microphone permission is needed to listen.');
      return false;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      pcm.current.take();
      await stream.start();
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
    vad.current = { heard: false, lastVoice: 0, chunkStart: Date.now(), noise: 0.05, cutting: false };
    setState('listening');
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream]);

  const pause = useCallback(async () => {
    if (stateRef.current !== 'listening') return;
    setState('paused');
    setLevel(0);
    cut();
    try {
      stream.stop();
      await setAudioModeAsync({ allowsRecording: false });
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream]);

  /** Stops and waits for the last words to be written. */
  const finish = useCallback(async () => {
    await pause();
    await queue.current;
    setState('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pause]);

  const reset = useCallback(() => setSegments([]), []);

  return { available: true, state, level, segments, interim: '', pending: pending > 0, error, start, pause, finish, reset };
}
