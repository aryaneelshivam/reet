import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CactusLM as CactusLMType, CactusLMMessage, CactusLMTool } from 'cactus-react-native';

/**
 * Loaded on first use, not at startup: if the app runs somewhere without Cactus's native code
 * (Expo Go, or a build that left it out), it still opens and simply goes without on-device models.
 */
type CactusModule = typeof import('cactus-react-native');
let cactus: CactusModule | null | undefined;
function lib(): CactusModule {
  if (cactus === undefined) {
    try {
      cactus = require('cactus-react-native') as CactusModule;
    } catch {
      cactus = null;
    }
  }
  if (!cactus) throw new Error('on-device models are not available in this build');
  return cactus;
}
type CactusLM = CactusLMType;

/**
 * On-device models through Cactus.
 * - chatLM: a small general model for conversation when there's no cloud brain.
 * - toolLM: a tiny function-calling model for phone commands. We prefer a Needle model when the
 *   installed Cactus registry offers one, and fall back to the Cactus default otherwise.
 */
const CHAT_MODEL = 'qwen3-0.6b';
/**
 * The model that turns a request into a phone action. Preferred in order: a Needle model (none
 * is compatible with cactus-react-native 1.13.1 yet; it's picked up automatically once one is),
 * then FunctionGemma 270M (Google's small function-calling model), then the chat model.
 */
const TOOL_MODELS = ['functiongemma-270m-it'];
const FALLBACK_TOOL_MODEL = 'qwen3-0.6b';
const TOOL_KEY = 'companion/toolModel/v1';

let chatLM: CactusLM | null = null;
let toolLM: CactusLM | null = null;
let toolModelSlug: string | null = null;
let chatReady = false;
let toolReady = false;

export const onDeviceSupported = true;

async function pickToolModel(): Promise<string> {
  if (toolModelSlug) return toolModelSlug;
  try {
    const keys = Object.keys(await lib().getRegistry());
    toolModelSlug = keys.find((k) => k.toLowerCase().includes('needle')) ?? TOOL_MODELS.find((m) => keys.includes(m)) ?? FALLBACK_TOOL_MODEL;
    AsyncStorage.setItem(TOOL_KEY, toolModelSlug).catch(() => {});
  } catch {
    // offline: keep using the one picked (and downloaded) before
    toolModelSlug = (await AsyncStorage.getItem(TOOL_KEY).catch(() => null)) ?? FALLBACK_TOOL_MODEL;
  }
  return toolModelSlug;
}

export async function getToolModelName(): Promise<string> {
  return pickToolModel();
}

const TOOL_DONE_KEY = 'companion/toolModelDownloaded/v1';
/** the action model is the chat model, standing in until the real one has downloaded */
let toolFallback = false;

/** Downloads the offline brain: the chat model, then the action model. */
export async function downloadModels(onProgress: (label: string, p: number) => void): Promise<void> {
  chatLM = chatLM ?? new (lib().CactusLM)({ model: CHAT_MODEL });
  await chatLM.download({ onProgress: (p) => onProgress(`Chat model (${CHAT_MODEL})`, p * 0.7) });
  chatReady = true;
  await downloadToolModel((p) => onProgress('Command model', 0.7 + p * 0.3));
}

/** Downloads the action model (FunctionGemma, or Needle once compatible). */
export async function downloadToolModel(onProgress?: (p: number) => void): Promise<void> {
  const slug = await pickToolModel();
  if (slug === CHAT_MODEL) {
    toolLM = chatLM;
    toolReady = chatReady;
    toolFallback = false;
    return;
  }
  const lm = new (lib().CactusLM)({ model: slug });
  await lm.download({ onProgress: (p) => onProgress?.(p) });
  toolLM = lm;
  toolReady = true;
  toolFallback = false;
  await AsyncStorage.setItem(TOOL_DONE_KEY, slug).catch(() => {});
}

/** The right action model is on the phone (not the chat model standing in for it). */
export function toolModelUpToDate() {
  return toolReady && !toolFallback;
}

/**
 * Loads what's already downloaded (only called when it is). If the action model hasn't been
 * fetched yet, the chat model stands in for it until it has (on Wi-Fi, see lib/models).
 */
export async function warmUp(): Promise<{ chat: boolean; tools: boolean }> {
  try {
    chatLM = chatLM ?? new (lib().CactusLM)({ model: CHAT_MODEL });
    await chatLM.download();
    chatReady = true;
    const slug = await pickToolModel();
    if (slug === CHAT_MODEL || (await AsyncStorage.getItem(TOOL_DONE_KEY).catch(() => null)) === slug) {
      toolLM = slug === CHAT_MODEL ? chatLM : (toolLM ?? new (lib().CactusLM)({ model: slug }));
      if (slug !== CHAT_MODEL) await toolLM.download();
      toolFallback = false;
    } else {
      toolLM = chatLM;
      toolFallback = true;
    }
    toolReady = true;
  } catch {
    // not downloaded or no network; stay offline
  }
  return { chat: chatReady, tools: toolReady };
}

export function isChatReady() {
  return chatReady;
}

export async function chatOnDevice(system: string, history: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  if (!chatLM || !chatReady) throw new Error('on-device chat model not ready');
  const messages: CactusLMMessage[] = [{ role: 'system', content: system }, ...history.slice(-10)];
  const res = await chatLM.complete({ messages, options: { maxTokens: 160, temperature: 0.8 } });
  // Small models sometimes leak <think> blocks; strip them.
  return res.response.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

export async function routeToolsOnDevice(
  text: string,
  tools: CactusLMTool[],
): Promise<{ name: string; arguments: Record<string, unknown> }[] | null> {
  if (!toolLM || !toolReady) return null;
  const res = await toolLM.complete({
    messages: [
      { role: 'system', content: 'You turn a spoken request into a phone action. Call a tool only if the user clearly asks for one.' },
      { role: 'user', content: text },
    ],
    tools,
    options: { maxTokens: 128, temperature: 0 },
  });
  return res.functionCalls?.length ? res.functionCalls : null;
}
