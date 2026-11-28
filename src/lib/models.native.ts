import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';
import { downloadModels, downloadToolModel, toolModelUpToDate, warmUp } from './brain/cactus';
import { downloadWhisperModel, whisperModelReady, whisperUpgradeNeeded } from './voice/stt.native';

/**
 * The two one-time downloads the phone app needs: the voice model (Whisper, ~142 MB, for listening)
 * and the offline brain (on-device chat and command models). They're too big to ship inside the
 * app, so onboarding fetches them with a progress bar; people can push that to the background and
 * carry on. When both are done, the character says so, once (see `markAnnounced`).
 */
export type Part = 'waiting' | 'downloading' | 'ready' | 'failed' | 'unsupported';
export interface ModelStatus {
  voice: Part;
  chat: Part;
  /** 0..1 across both downloads */
  progress: number;
  /** true once both are done */
  done: boolean;
  /** the character has already said they're ready */
  announced: boolean;
}

/** roughly how the download time splits between the two */
const VOICE_SHARE = 0.12;
const KEY = 'companion/models/v1';

let status: ModelStatus = { voice: whisperModelReady() ? 'ready' : 'waiting', chat: 'waiting', progress: 0, done: false, announced: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<ModelStatus>) => {
  const next = { ...status, ...patch };
  next.done = next.voice === 'ready' && next.chat === 'ready';
  if (next.done) next.progress = 1;
  status = next;
  listeners.forEach((l) => l());
};
const save = () => AsyncStorage.setItem(KEY, JSON.stringify({ chat: status.chat === 'ready', announced: status.announced })).catch(() => {});

export const getModelStatus = () => status;
export function useModelStatus(): ModelStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
    () => status,
  );
}

/** Wi-Fi (or a cable): fine for big downloads. */
export async function onWifi(): Promise<boolean> {
  try {
    const s = await Network.getNetworkStateAsync();
    return s.type === Network.NetworkStateType.WIFI || s.type === Network.NetworkStateType.ETHERNET;
  } catch {
    return true;
  }
}

let loaded: Promise<void> | null = null;
/** At launch: remember what's already on the phone and load it. Downloads nothing. */
export function loadModels(): Promise<void> {
  loaded ??= (async () => {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY).catch(() => null)) ?? '{}') as { chat?: boolean; announced?: boolean };
    set({ announced: !!saved.announced });
    if (saved.chat) {
      // already on disk: this only loads it
      const r = await warmUp();
      set({ chat: r.chat ? 'ready' : 'waiting' });
    }
  })();
  return loaded;
}

let running: Promise<void> | null = null;
let wifiWatch: { remove(): void } | null = null;

/**
 * Fetches whatever's missing (voice first: it's smaller and it's what lets them talk). Safe to
 * call more than once. With `wifiOnly`, on mobile data it waits and starts by itself on Wi-Fi.
 */
export function startDownloads(o: { wifiOnly?: boolean } = {}): Promise<void> {
  running ??= (async () => {
    await loadModels();
    if (status.done && !whisperUpgradeNeeded() && toolModelUpToDate()) return;
    if (o.wifiOnly && !(await onWifi())) {
      wifiWatch ??= Network.addNetworkStateListener((s) => {
        if (s.type !== Network.NetworkStateType.WIFI && s.type !== Network.NetworkStateType.ETHERNET) return;
        wifiWatch?.remove();
        wifiWatch = null;
        void startDownloads();
      });
      return;
    }
    if (status.voice !== 'ready') {
      set({ voice: 'downloading' });
      try {
        await downloadWhisperModel((p) => set({ progress: p * VOICE_SHARE }));
        set({ voice: 'ready', progress: VOICE_SHARE });
      } catch {
        set({ voice: 'failed' });
      }
    }
    if (status.chat !== 'ready') {
      set({ chat: 'downloading' });
      try {
        await downloadModels((_label, p) => set({ progress: VOICE_SHARE + p * (1 - VOICE_SHARE) }));
        set({ chat: 'ready' });
        save();
      } catch {
        set({ chat: 'failed' });
      }
    }
    // phones with the older full-size voice model: fetch the smaller, faster one quietly
    // (the old one keeps working until it's done)
    if (whisperUpgradeNeeded()) await downloadWhisperModel().catch(() => {});
    // phones that downloaded the brain before the action model changed: fetch it quietly too
    if (status.chat === 'ready' && !toolModelUpToDate()) await downloadToolModel().catch(() => {});
  })().finally(() => {
    running = null;
  });
  return running;
}

/** The character has told them (or they watched it finish): don't say it again. */
export function markAnnounced() {
  set({ announced: true });
  save();
}
