import { useSyncExternalStore } from 'react';

/**
 * Web: speech uses the browser's recogniser, so there's nothing to download. Same shape as
 * models.native.ts.
 */
export type Part = 'waiting' | 'downloading' | 'ready' | 'failed' | 'unsupported';
export interface ModelStatus {
  voice: Part;
  progress: number;
  done: boolean;
  announced: boolean;
  loaded: boolean;
}
const status: ModelStatus = { voice: 'unsupported', progress: 1, done: true, announced: true, loaded: true };
export const getModelStatus = () => status;
export const useModelStatus = (): ModelStatus => useSyncExternalStore(() => () => {}, () => status, () => status);
export async function onWifi() {
  return true;
}
export async function loadModels() {}
export async function startDownloads(_o: { wifiOnly?: boolean } = {}) {}
export function markAnnounced() {}
