import AsyncStorage from '@react-native-async-storage/async-storage';
import { tokenFor } from '../config';
import type { Extraction } from '../extract';

/**
 * Sent with every request: the hosted server's token (see config.ts), and a device id. The id is
 * random, made on first use: it lets the server limit each phone separately, and says nothing
 * about who you are.
 */
const DEVICE_KEY = 'companion/device/v1';
let device: Promise<string> | null = null;
function deviceId(): Promise<string> {
  device ??= (async () => {
    const saved = await AsyncStorage.getItem(DEVICE_KEY).catch(() => null);
    if (saved) return saved;
    const id = Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
    await AsyncStorage.setItem(DEVICE_KEY, id).catch(() => {});
    return id;
  })();
  return device;
}
async function headers(url: string, json = false): Promise<Record<string, string>> {
  const token = tokenFor(url);
  return {
    ...(json ? { 'content-type': 'application/json' } : {}),
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    'x-companion-device': await deviceId(),
  };
}

/**
 * Client for the companion server in /server. The server holds the Anthropic API key;
 * the app never ships one. Requests time out fast so the companion falls back gracefully.
 */
async function post<T>(serverUrl: string, path: string, body: unknown, timeoutMs = 20000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${serverUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: await headers(serverUrl, true),
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`server ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function cloudHealthy(serverUrl: string): Promise<boolean> {
  if (!serverUrl) return false;
  try {
    const ctrl = new AbortController();
    // the hosted server is a long way from some phones: give the first (TLS) request time
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`${serverUrl.replace(/\/$/, '')}/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

/** One reply. `system` is the stable persona (cached on the server); `context` changes every turn. */
export async function chatCloud(
  serverUrl: string,
  system: string,
  context: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
): Promise<string> {
  const r = await post<{ text: string }>(serverUrl, '/chat', { system, context, messages });
  return r.text;
}

/** What to remember from one message. `previous` is the companion's line it answers; `openFollowUps` can be resolved by number. */
export async function extractCloud(
  serverUrl: string,
  text: string,
  knownPeople: string[],
  o: { previous?: string; openFollowUps?: string[] } = {},
): Promise<Extraction> {
  return post<Extraction>(serverUrl, '/extract', { text, knownPeople, today: new Date().toISOString().slice(0, 10), previous: o.previous, openFollowUps: o.openFollowUps ?? [] }, 15000);
}

/** Folds older messages into the running "story so far". */
export async function summarizeCloud(
  serverUrl: string,
  body: { previous: string; user: string; companion: string; messages: { role: 'user' | 'assistant'; content: string; at: string }[] },
): Promise<string> {
  const r = await post<{ summary: string }>(serverUrl, '/summarize', body, 30000);
  return r.summary;
}

/**
 * What the server offers: whether it's reachable, and which of its keys are set: `chat` for
 * Claude (ANTHROPIC_API_KEY), `voice` for the natural voice (ELEVENLABS_API_KEY).
 */
export async function cloudInfo(serverUrl: string): Promise<{ ok: boolean; chat: boolean; voice: boolean }> {
  if (!serverUrl) return { ok: false, chat: false, voice: false };
  try {
    const ctrl = new AbortController();
    // the hosted server is a long way from some phones: give the first (TLS) request time
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`${serverUrl.replace(/\/$/, '')}/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, chat: false, voice: false };
    const j = (await res.json()) as { chat?: boolean; voice?: boolean };
    // servers from before the key check didn't say: assume their Claude key is set
    return { ok: true, chat: j.chat ?? true, voice: !!j.voice };
  } catch {
    return { ok: false, chat: false, voice: false };
  }
}

export interface CloudVoice {
  id: string;
  name: string;
  accent?: string;
  gender?: string;
  description?: string;
  /** false: a library voice, which needs a paid voice plan */
  builtIn?: boolean;
}

/** The natural voices available on the server's voice account. */
export async function cloudVoices(serverUrl: string): Promise<CloudVoice[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${serverUrl.replace(/\/$/, '')}/voices`, { signal: ctrl.signal, headers: await headers(serverUrl) });
    if (!res.ok) return [];
    return ((await res.json()) as { voices?: CloudVoice[] }).voices ?? [];
  } finally {
    clearTimeout(timer);
  }
}

/** Starts natural speech on the server; resolves with the URL its audio streams from. */
export async function cloudSpeak(serverUrl: string, text: string, opts: { voiceId?: string; mood?: string; speed?: number }): Promise<string> {
  const base = serverUrl.replace(/\/$/, '');
  const r = await post<{ url: string }>(base, '/speak', { text, ...opts }, 8000);
  return `${base}${r.url}`;
}
