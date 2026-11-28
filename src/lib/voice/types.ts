export type VoiceState = 'idle' | 'listening' | 'transcribing';

/** For hands-free listening: the recogniser tells you when the speaker is done. */
export interface ListenOptions {
  /** called once the speaker has said something and then paused (about 1.2 s) */
  onSpeechEnd?: () => void;
  /** called when nothing has been said for a long while; the caller can restart */
  onIdle?: () => void;
}

export interface VoiceInput {
  /** Speech recognition is possible on this platform/build. */
  available: boolean;
  /** The on-device model is downloaded (always true on web, which uses the browser's recogniser). */
  modelReady: boolean;
  state: VoiceState;
  /** 0..1 microphone level for animating the character while listening. */
  level: number;
  error?: string;
  /** Starts listening. Resolves false if it couldn't (no permission, no model…). */
  start: (opts?: ListenOptions) => Promise<boolean>;
  /** Start (or stop, with {}) watching for the end of speech in the current listening session. */
  watch: (opts: ListenOptions) => void;
  /** Stops listening and resolves with the transcript ('' if nothing was heard). */
  stop: () => Promise<string>;
  /** Stops listening and throws the audio away. */
  cancel: () => Promise<void>;
}
