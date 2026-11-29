import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';
import { downloadWhisperModel, whisperModelReady, whisperUpgradeNeeded } from './voice/stt.native';

/**
 * The one download the phone app needs: the voice model (Whisper, for listening). It runs on the
 * phone, so speech is understood without sending recordings anywhere. Replies come from Claude
 * through the companion server; there is no AI model on the phone. Onboarding fetches the voice
 * model with a progress bar; people can push that to the background and carry on. When it's done,
 * the character says so, once (see `markAnnounced`).
 */
export type Part = 'waiting' | 'downloading' | 'ready' | 'failed' | 'unsupported';
export interface ModelStatus {
  voice: Part;
  /** 0..1 */
  progress: number;
  /** true once the voice model is on the phone */
  done: boolean;
  /** the character has already said it's ready */
  announced: boolean;
  /** the saved state (incl. `announced`) has been read: nothing may announce before this */
  loaded: boolean;
}

const KEY = 'companion/models/v1';

let status: ModelStatus = { voice: whisperModelReady() ? 'ready' : 'waiting', progress: 0, done: false, announced: false, loaded: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<ModelStatus>) => {
  const next = { ...status, ...patch };
  next.done = next.voice === 'ready';
  if (next.done) next.progress = 1;
  status = next;
  listeners.forEach((l) => l());
};
set({});
const save = () => AsyncStorage.setItem(KEY, JSON.stringify({ announced: status.announced })).catch(() => {});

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
/** At launch: remember whether the character already announced it. Downloads nothing. */
export function loadModels(): Promise<void> {
  loaded ??= (async () => {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY).catch(() => null)) ?? '{}') as { announced?: boolean };
    set({ announced: !!saved.announced, voice: whisperModelReady() ? 'ready' : status.voice, loaded: true });
  })();
  return loaded;
}

let running: Promise<void> | null = null;
let wifiWatch: { remove(): void } | null = null;

/**
 * Fetches the voice model if it's missing. Safe to call more than once. With `wifiOnly`, on
 * mobile data it waits and starts by itself on Wi-Fi.
 */
export function startDownloads(o: { wifiOnly?: boolean } = {}): Promise<void> {
  running ??= (async () => {
    await loadModels();
    if (status.done && !whisperUpgradeNeeded()) return;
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
        await downloadWhisperModel((p) => set({ progress: p }));
        set({ voice: 'ready' });
      } catch {
        set({ voice: 'failed' });
      }
    }
    // phones with the older full-size voice model: fetch the smaller, faster one quietly
    // (the old one keeps working until it's done)
    if (whisperUpgradeNeeded()) await downloadWhisperModel().catch(() => {});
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
