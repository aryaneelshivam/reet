import { useSyncExternalStore } from 'react';

/**
 * Web: there are no on-device models (they run in the iOS and Android app), and speech uses the
 * browser's recogniser, so there's nothing to download. Same shape as models.native.ts.
 */
export type Part = 'waiting' | 'downloading' | 'ready' | 'failed' | 'unsupported';
export interface ModelStatus {
  voice: Part;
  chat: Part;
  progress: number;
  done: boolean;
  announced: boolean;
}
const status: ModelStatus = { voice: 'unsupported', chat: 'unsupported', progress: 1, done: true, announced: true };
export const getModelStatus = () => status;
export const useModelStatus = (): ModelStatus => useSyncExternalStore(() => () => {}, () => status, () => status);
export async function onWifi() {
  return true;
}
export async function loadModels() {}
export async function startDownloads(_o: { wifiOnly?: boolean } = {}) {}
export function markAnnounced() {}
