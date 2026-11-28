import { useCallback, useRef, useState } from 'react';
import type { Dictation, DictationState } from './dictation.types';

export type { Dictation } from './dictation.types';

/**
 * Web dictation with the browser's speech recogniser (Chrome, Edge, Safari): continuous, with the
 * words appearing as they're spoken. Phones use dictation.native.ts (Whisper).
 */
type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};
const getCtor = (): (new () => Rec) | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => Rec) | undefined;
};

export function useDictation(): Dictation {
  const [state, setStateRaw] = useState<DictationState>('idle');
  const stateRef = useRef<DictationState>('idle');
  const setState = (s: DictationState) => {
    stateRef.current = s;
    setStateRaw(s);
  };
  const [segments, setSegments] = useState<string[]>([]);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string>();
  const rec = useRef<Rec | null>(null);
  const ended = useRef<(() => void) | null>(null);
  const decay = useRef<ReturnType<typeof setInterval>>(undefined);

  const begin = () => {
    const Ctor = getCtor();
    if (!Ctor) return false;
    const r = new Ctor();
    r.lang = 'en-IN';
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0]?.transcript.trim() ?? '';
        if (!text) continue;
        if (res.isFinal) setSegments((s) => [...s, text.charAt(0).toUpperCase() + text.slice(1)]);
        else live += ` ${text}`;
      }
      setInterim(live.trim());
      // no microphone meter on the web: words arriving make the level pulse
      setLevel(0.6 + Math.random() * 0.4);
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setError(e.error === 'not-allowed' ? 'Microphone permission is needed to listen.' : "Couldn't hear that. Try again?");
    };
    // browsers stop after a while: keep going until they pause or finish
    r.onend = () => {
      setInterim('');
      if (stateRef.current === 'listening') {
        try {
          r.start();
          return;
        } catch {}
      }
      ended.current?.();
      ended.current = null;
    };
    rec.current = r;
    r.start();
    return true;
  };

  const start = useCallback(async () => {
    setError(undefined);
    try {
      if (!begin()) {
        setError('This browser has no speech recognition. Try Chrome or the phone app.');
        return false;
      }
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
    setState('listening');
    clearInterval(decay.current);
    decay.current = setInterval(() => setLevel((l) => (l < 0.02 ? 0 : l * 0.8)), 100);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopRec = () =>
    new Promise<void>((resolve) => {
      const r = rec.current;
      if (!r) return resolve();
      const t = setTimeout(resolve, 1500);
      ended.current = () => {
        clearTimeout(t);
        resolve();
      };
      r.stop();
    });

  const pause = useCallback(async () => {
    if (stateRef.current !== 'listening') return;
    setState('paused');
    clearInterval(decay.current);
    setLevel(0);
    await stopRec();
  }, []);

  const finish = useCallback(async () => {
    await pause();
    setState('idle');
  }, [pause]);

  const reset = useCallback(() => {
    setSegments([]);
    setInterim('');
  }, []);

  return { available: !!getCtor(), state, level, segments, interim, pending: false, error, start, pause, finish, reset };
}
