/**
 * Web / unsupported-platform stub for on-device Cactus models.
 * Metro picks cactus.native.ts on iOS and Android.
 */
export const onDeviceSupported = false;

type Tool = { name: string; description: string; parameters: unknown };

export async function getToolModelName(): Promise<string> {
  return 'unavailable on web';
}
export async function downloadModels(_onProgress: (label: string, p: number) => void): Promise<void> {
  throw new Error('On-device models need the iOS or Android app.');
}
export async function warmUp() {
  return { chat: false, tools: false };
}
export function isChatReady() {
  return false;
}
export async function chatOnDevice(_system: string, _history: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  throw new Error('unavailable');
}
export async function routeToolsOnDevice(_text: string, _tools: Tool[]): Promise<{ name: string; arguments: Record<string, unknown> }[] | null> {
  return null;
}
export async function downloadToolModel(_onProgress?: (p: number) => void): Promise<void> {}
export function toolModelUpToDate() {
  return true;
}
