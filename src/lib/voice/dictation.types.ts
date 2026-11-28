export type DictationState = 'idle' | 'listening' | 'paused';

/** Long-form dictation: words arrive as they speak, a phrase at a time. */
export interface Dictation {
  available: boolean;
  state: DictationState;
  /** 0..1 microphone level */
  level: number;
  /** finished phrases, in order */
  segments: string[];
  /** the phrase still being spoken (web only; on phones words arrive at each pause) */
  interim: string;
  /** words are still being written down */
  pending: boolean;
  error?: string;
  start: () => Promise<boolean>;
  pause: () => Promise<void>;
  /** stops and waits for the last words */
  finish: () => Promise<void>;
  reset: () => void;
}
