import { useCallback, useEffect, useRef, useState } from 'react';
import type { ListenOptions, VoiceInput, VoiceState } from './types';

/**
 * Web speech-to-text using the browser's SpeechRecognition API (Chrome, Edge, Safari).
 * On iOS/Android, Metro uses stt.native.ts (whisper.cpp, fully on-device) instead.
 *
 * The Web Speech API has no microphone meter, so the level pulses as words arrive and decays
 * between them, and "they've stopped talking" means no new words for QUIET_MS.
 */
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

/** Looked up when needed (not at import), so a recogniser that appears later is found. */
const getCtor = (): (new () => Recognition) | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => Recognition) | undefined;
};

export const sttSupported = !!getCtor();

export function whisperModelReady() {
  return true;
}
export async function downloadWhisperModel(_onProgress?: (p: number) => void) {}

/** The pause, after some words, that ends a turn in hands-free mode. */
const QUIET_MS = 1200;
/** Benign: the browser stops by itself after a silence; we abort on purpose when cancelling. */
const SILENT_ERRORS = new Set(['no-speech', 'aborted']);
const FRIENDLY: Record<string, string> = {
  'not-allowed': 'Microphone permission is needed to listen.',
  'service-not-allowed': 'Microphone permission is needed to listen.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech recognition needs an internet connection in this browser.',
};

interface Session {
  text: string;
  heardAt: number;
  ended: boolean;
  stopping: boolean;
  fired: boolean;
  opts: ListenOptions;
}
const blank = (opts: ListenOptions = {}): Session => ({ text: '', heardAt: 0, ended: false, stopping: false, fired: false, opts });

export function useVoiceInput(): VoiceInput {
  const [state, setState] = useState<VoiceState>('idle');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string>();
  const rec = useRef<Recognition | null>(null);
  const live = useRef<Session>(blank());
  const ended = useRef<(() => void) | null>(null);

  useEffect(() => () => rec.current?.abort?.(), []);

  // pulse the level as words arrive; in hands-free mode, a pause after some words ends the turn
  useEffect(() => {
    if (state !== 'listening') {
      setLevel(0);
      return;
    }
    const id = setInterval(() => {
      const L = live.current;
      const since = Date.now() - L.heardAt;
      setLevel((x) => (L.heardAt && since < 250 ? 0.55 + Math.random() * 0.4 : Math.max(0.06, x * 0.7)));
      if (L.opts.onSpeechEnd && !L.fired && L.text && since > QUIET_MS) {
        L.fired = true;
        L.opts.onSpeechEnd();
      }
    }, 120);
    return () => clearInterval(id);
  }, [state]);

  const start = useCallback(async (opts: ListenOptions = {}) => {
    const Ctor = getCtor();
    if (!Ctor) {
      setError('Speech recognition is not supported in this browser.');
      return false;
    }
    rec.current?.abort?.();
    setError(undefined);
    const session = blank(opts);
    live.current = session;
    const r = new Ctor();
    r.lang = 'en-US';
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => {
      session.text = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      session.heardAt = Date.now();
    };
    r.onerror = (e) => {
      if (!SILENT_ERRORS.has(e.error)) setError(FRIENDLY[e.error] ?? `Couldn't listen (${e.error}).`);
    };
    r.onend = () => {
      session.ended = true;
      ended.current?.();
      if (rec.current !== r || session.stopping) return;
      // The browser stopped by itself (a long silence, a time limit).
      rec.current = null;
      setState('idle');
      if (session.text && session.opts.onSpeechEnd && !session.fired) {
        session.fired = true;
        session.opts.onSpeechEnd();
      } else if (!session.text) session.opts.onIdle?.();
    };
    rec.current = r;
    try {
      r.start();
    } catch (e) {
      rec.current = null;
      setError((e as Error).message);
      return false;
    }
    setState('listening');
    return true;
  }, []);

  const watch = useCallback((opts: ListenOptions) => {
    live.current.opts = opts;
    live.current.fired = false;
  }, []);

  const stop = useCallback(async () => {
    const r = rec.current;
    const L = live.current;
    L.stopping = true;
    if (r && !L.ended) {
      setState('transcribing');
      await new Promise<void>((resolve) => {
        ended.current = resolve;
        r.stop();
        setTimeout(resolve, 1500);
      });
    }
    ended.current = null;
    if (rec.current === r) rec.current = null;
    setState('idle');
    const out = L.text;
    L.text = '';
    return out;
  }, []);

  const cancel = useCallback(async () => {
    const r = rec.current;
    const L = live.current;
    L.stopping = true;
    L.text = '';
    rec.current = null;
    try {
      if (r?.abort) r.abort();
      else r?.stop();
    } catch {
      // already stopped
    }
    setState('idle');
  }, []);

  return { available: sttSupported || !!getCtor(), modelReady: true, state, level, error, start, watch, stop, cancel };
}
