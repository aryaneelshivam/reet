import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { stopSpeaking } from './tts';
import type { VoiceInput } from './types';

/** off · hold (press and hold to talk) · locked (hands-free until ended) */
export type TalkMode = 'off' | 'hold' | 'locked';
/** what the conversation is doing right now */
export type TalkPhase = 'idle' | 'listening' | 'transcribing' | 'responding';

export interface Conversation {
  mode: TalkMode;
  phase: TalkPhase;
  /** press: start listening */
  holdStart: () => void;
  /** release: end your turn and send it */
  holdEnd: () => void;
  /** a press too short to say anything: throw it away */
  holdCancel: () => void;
  /** switch to hands-free (from a hold, or straight from off) */
  lock: () => void;
  /** end hands-free: stop listening and speaking */
  unlock: () => void;
  toggleHandsFree: () => void;
  /** hands-free: "I'm done talking", without waiting for the pause */
  endTurnNow: () => void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Two ways to talk to the companion:
 *  - hold: press and hold to talk; letting go ends your turn and sends it.
 *  - locked: hands-free. It listens, notices when you pause, answers out loud, then listens
 *    again, and keeps going until you end it. It never listens while it is speaking (so it
 *    doesn't hear itself); tapping it while it speaks cuts it short and it listens again.
 *
 * `respond` gets what was heard and should resolve once the reply has been spoken.
 * Leaving the app (or the screen, via `unlock`) ends a hands-free conversation.
 */
export function useConversation(
  voice: VoiceInput,
  respond: (heard: string, handsFree: boolean) => Promise<void>,
  opts: { /** a hold ended with nothing understood */ onMissed?: () => void } = {},
): Conversation {
  const [mode, setModeState] = useState<TalkMode>('off');
  const [phase, setPhaseState] = useState<TalkPhase>('idle');
  const modeRef = useRef<TalkMode>('off');
  const phaseRef = useRef<TalkPhase>('idle');
  const setMode = (m: TalkMode) => {
    modeRef.current = m;
    setModeState(m);
  };
  const setPhase = (p: TalkPhase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const respondRef = useRef(respond);
  respondRef.current = respond;
  const optsRef = useRef(opts);
  optsRef.current = opts;
  /** bumped whenever a conversation ends, so its pending async steps quietly stop */
  const session = useRef(0);
  const finishing = useRef(false);

  const handsFreeHooks = (s: number) => ({ onSpeechEnd: () => void finish(s), onIdle: () => void restart(s) });
  const alive = (s: number) => s === session.current && modeRef.current !== 'off';

  const listen = async (s: number) => {
    setPhase('listening');
    const ok = await voiceRef.current.start(modeRef.current === 'locked' ? handsFreeHooks(s) : {});
    if (!ok) {
      if (s === session.current) {
        setMode('off');
        setPhase('idle');
      }
      return;
    }
    // released (or ended) while the microphone was still starting up
    if (!alive(s)) await voiceRef.current.cancel();
  };

  /** nothing said for a long while: start a fresh listen (keeps recordings small) */
  const restart = async (s: number) => {
    if (!alive(s) || modeRef.current !== 'locked') return;
    await voiceRef.current.cancel();
    if (alive(s) && modeRef.current === 'locked') void listen(s);
  };

  const finish = async (s = session.current) => {
    if (finishing.current || !alive(s)) return;
    finishing.current = true;
    setPhase('transcribing');
    const heard = await voiceRef.current.stop();
    finishing.current = false;
    if (!alive(s)) return;
    const handsFree = modeRef.current === 'locked';
    if (heard) {
      setPhase('responding');
      try {
        await respondRef.current(heard, handsFree);
      } catch {
        // the reply failed; carry on listening
      }
    }
    if (!alive(s)) return;
    if (modeRef.current === 'locked') {
      await wait(300);
      if (alive(s) && modeRef.current === 'locked') void listen(s);
    } else {
      if (!heard) optsRef.current.onMissed?.();
      setMode('off');
      setPhase('idle');
    }
  };

  const holdStart = () => {
    if (modeRef.current !== 'off') return;
    session.current += 1;
    stopSpeaking();
    setMode('hold');
    void listen(session.current);
  };

  const holdEnd = () => {
    if (modeRef.current === 'hold') void finish();
  };

  const holdCancel = () => {
    if (modeRef.current !== 'hold') return;
    session.current += 1;
    setMode('off');
    setPhase('idle');
    void voiceRef.current.cancel();
  };

  const lock = () => {
    if (modeRef.current === 'locked') return;
    if (modeRef.current === 'hold') {
      setMode('locked');
      // keep what has been said so far; from now on a pause ends the turn
      if (phaseRef.current === 'listening') voiceRef.current.watch(handsFreeHooks(session.current));
      return;
    }
    session.current += 1;
    stopSpeaking();
    setMode('locked');
    void listen(session.current);
  };

  const unlock = () => {
    if (modeRef.current === 'off') return;
    session.current += 1;
    finishing.current = false;
    setMode('off');
    setPhase('idle');
    stopSpeaking();
    void voiceRef.current.cancel();
  };

  const endTurnNow = () => {
    if (modeRef.current === 'locked' && phaseRef.current === 'listening') void finish();
  };

  // Leaving the app ends a conversation; unmounting stops everything. Only a real, lasting
  // 'background' counts: iOS goes 'inactive' for the microphone permission prompt, Control
  // Centre and the like, which must not end a conversation that is just starting.
  useEffect(() => {
    // Android also reports a blink of 'background' when the microphone starts (system screens
    // come and go), so only a stay of more than a second ends the conversation.
    let away: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', (st) => {
      clearTimeout(away);
      if (st === 'background' && modeRef.current !== 'off') away = setTimeout(() => AppState.currentState !== 'active' && unlock(), 1200);
    });
    return () => {
      clearTimeout(away);
      sub.remove();
      session.current += 1;
      stopSpeaking();
      void voiceRef.current.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    mode,
    phase,
    holdStart,
    holdEnd,
    holdCancel,
    lock,
    unlock,
    toggleHandsFree: () => (modeRef.current === 'locked' ? unlock() : lock()),
    endTurnNow,
  };
}
