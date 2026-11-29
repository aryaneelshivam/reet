import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { DEFAULT_AVATAR, normalizeAvatar, presetAvatar, PRESETS } from '../components/buddy/avatar';
import type { AppState } from './types';
import { DEFAULT_SERVER } from './config';

const KEY = 'companion/state/v1';

export const initialState: AppState = {
  version: 1,
  onboarded: false,
  bondXp: 0,
  character: {
    name: PRESETS[0].label,
    avatar: DEFAULT_AVATAR,
    view: 'full',
    personality: { playfulness: 0.6, directness: 0.3, chattiness: 0.5, curiosity: 0.7 },
    voice: { pitch: 1.05, rate: 0.95 },
  },
  user: { name: '', roles: ['listener'], checkInHour: 20, metAt: Date.now() },
  moods: [],
  memories: [],
  people: [],
  dates: [],
  habits: [],
  tasks: [],
  notes: [],
  chat: [],
  experiences: [],
  thoughts: [],
  followUps: [],
  story: { summary: '', upTo: 0, updatedAt: 0 },
  settings: {
    brain: 'cloud',
    // a build can point at its companion server (docker-compose sets this; see README)
    serverUrl: DEFAULT_SERVER,
    serverChosen: true,
    proactive: true,
    voiceReplies: true,
    ambientLogging: true,
    quietStart: 22,
    quietEnd: 8,
  },
  lastActiveAt: Date.now(),
};

let state: AppState = initialState;
let hydrated = false;
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function emit() {
  listeners.forEach((l) => l());
}

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, 250);
}

export async function hydrate(): Promise<void> {
  if (hydrated) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<AppState>;
      state = {
        ...initialState,
        ...saved,
        character: migrateCharacter(saved.character ?? {}),
        user: { ...initialState.user, ...saved.user },
        // (installs from before this flag existed haven't settled their address yet)
        settings: withServer({ ...initialState.settings, ...saved.settings, brain: 'cloud', serverChosen: saved.settings?.serverChosen ?? false }),
      };
    }
  } catch {
    // Corrupt storage: start fresh rather than crash.
  }
  hydrated = true;
  emit();
}

/**
 * Every install reaches the hosted server: a blank address always becomes it, and once (on the
 * first launch with this version) so does an address left over from testing against a computer
 * on the local network. After that, an address picked in Settings is kept, local or not.
 */
const LOCAL = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[\w-]+\.local\b)/i;
function withServer(settings: AppState['settings']): AppState['settings'] {
  if (!DEFAULT_SERVER.startsWith('https://')) return settings;
  if (!settings.serverUrl) return { ...settings, serverUrl: DEFAULT_SERVER, serverChosen: true };
  if (!settings.serverChosen) return { ...settings, serverUrl: LOCAL.test(settings.serverUrl) ? DEFAULT_SERVER : settings.serverUrl, serverChosen: true };
  return settings;
}

type OldCharacter = Partial<AppState['character']> & {
  ears?: string;
  accessory?: string;
  buddy?: string;
  outfit?: string;
  // from when the 3D Sprouts were a choice (they've been removed)
  style?: string;
  species?: string;
  color?: string;
};

/**
 * Older saves: anyone who had picked a 3D Sprout (since removed) becomes a person, keeping their
 * companion's name and the avatar they had made (or the default one); saves from before the
 * avatar editor become the preset they had picked.
 */
function migrateCharacter(saved: OldCharacter): AppState['character'] {
  const { ears: _e, accessory: _a, buddy, outfit, style: _s, species: _sp, color: _c, ...rest } = saved;
  const out: AppState['character'] = { ...initialState.character, ...rest };
  // Before the avatar editor, people were picked from presets by id with an outfit colour.
  if (!saved.avatar && buddy) out.avatar = { ...presetAvatar(buddy), ...(outfit ? { outfitColor: outfit } : {}) };
  out.avatar = normalizeAvatar(out.avatar);
  if (out.view !== 'full' && out.view !== 'close') out.view = 'full';
  return out;
}

export function getState(): AppState {
  return state;
}

export function isHydrated(): boolean {
  return hydrated;
}

/** Immutable update. Pass a function that returns the changed slice. */
export function setState(update: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const patch = typeof update === 'function' ? update(state) : update;
  state = { ...state, ...patch };
  persist();
  emit();
}

export function resetState() {
  state = { ...initialState, user: { ...initialState.user, metAt: Date.now() } };
  persist();
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  );
}

export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => hydrated, () => hydrated);
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const dayKey = (d: Date | number = Date.now()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** Cap list sizes so storage stays small on low-end phones. */
export const capped = <T>(arr: T[], n: number) => (arr.length > n ? arr.slice(arr.length - n) : arr);

const BOND_LEVELS = [
  { xp: 0, name: 'Just met' },
  { xp: 40, name: 'Getting to know you' },
  { xp: 150, name: 'Friends' },
  { xp: 400, name: 'Close friends' },
  { xp: 900, name: 'Kindred spirits' },
];

export function bondLevel(xp: number) {
  let idx = 0;
  BOND_LEVELS.forEach((l, i) => {
    if (xp >= l.xp) idx = i;
  });
  const next = BOND_LEVELS[idx + 1];
  const cur = BOND_LEVELS[idx];
  return {
    level: idx + 1,
    name: cur.name,
    progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1,
  };
}

/** Selectors must return stable references; useSyncExternalStore re-renders on identity change. */
export function addBond(xp: number) {
  setState((s) => ({ bondXp: s.bondXp + xp }));
}
