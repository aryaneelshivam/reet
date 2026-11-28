import { createAudioPlayer, type AudioPlayer, type AudioSample, type AudioStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { cloudInfo, cloudSpeak } from '../brain/cloud';
import { getState } from '../store';
import type { CharacterConfig, Expression, Mood } from '../types';

/**
 * The companion's voice.
 *
 * - Natural voice: when the companion server has a voice service (ElevenLabs) set up, replies are
 *   spoken by a human-sounding neural voice. Audio streams while it is generated, and the
 *   character's mouth follows the real loudness of the speech.
 * - On-phone voice: otherwise (offline, or no server), the best voice installed on the phone, at
 *   its natural pitch. Pitch shifting is what made the old voice sound robotic, so it's gone.
 *
 * Respects "Speak replies aloud" unless `force` is set (a hands-free conversation is spoken by
 * definition). Starting a new line, or stopSpeaking(), ends the one before (its onDone fires).
 */
export interface SpeakOptions {
  onStart?: () => void;
  onDone?: () => void;
  force?: boolean;
  /** the face it speaks with: shades how the natural voice delivers the line */
  mood?: Expression;
  /** try a voice without saving it (Settings) */
  voice?: Partial<CharacterConfig['voice']> & { engine?: 'natural' | 'device' };
}

interface Utterance {
  done: boolean;
  onDone?: () => void;
  player?: AudioPlayer;
  subs: { remove(): void }[];
  timer?: ReturnType<typeof setTimeout>;
  device?: boolean;
  /** ends the wait for natural audio to start (when it's stopped first) */
  settle?: () => void;
}

let current: Utterance | null = null;

export function speak(text: string, opts: SpeakOptions = {}) {
  const s = getState();
  if (!s.settings.voiceReplies && !opts.force) return void opts.onDone?.();
  const line = forSpeech(text);
  if (!line) return void opts.onDone?.();
  stopSpeaking();
  const u: Utterance = { done: false, onDone: opts.onDone, subs: [] };
  current = u;
  const v = { ...s.character.voice, ...opts.voice };
  void (async () => {
    const natural = opts.voice?.engine !== 'device' && (await naturalReady());
    if (u.done) return;
    if (natural) {
      try {
        await speakNatural(u, line, opts, v);
        return;
      } catch {
        if (u.done) return;
      }
    }
    await speakDevice(u, line, opts, v);
  })();
}

/** Stops whatever is being said; its onDone fires. */
export function stopSpeaking() {
  const u = current;
  if (u?.device) Speech.stop();
  if (u) finish(u);
  else Speech.stop();
}

function finish(u: Utterance) {
  if (u.done) return;
  u.done = true;
  release(u);
  if (current === u) current = null;
  u.onDone?.();
}

function release(u: Utterance) {
  clearTimeout(u.timer);
  u.settle?.();
  u.settle = undefined;
  u.subs.forEach((x) => x.remove());
  u.subs = [];
  const p = u.player;
  u.player = undefined;
  if (p) {
    try {
      p.pause();
    } catch {}
    // not from inside the player's own event
    setTimeout(() => {
      try {
        p.remove();
      } catch {}
    }, 0);
  }
}

// ------------------------------------------------------------------ natural voice (server)

/** What the server said it can do, re-checked every few minutes (or sooner after a failure). */
let info: { url: string; voice: boolean; at: number; ttl: number } | null = null;

/** The natural voice is used only where cloud replies are allowed: Offline / On-device mode keeps text on the phone. */
async function naturalReady() {
  const { serverUrl, brain } = getState().settings;
  if (!serverUrl || brain === 'offline' || brain === 'onDevice') return false;
  if (info && info.url === serverUrl && Date.now() - info.at < info.ttl) return info.voice;
  const r = await cloudInfo(serverUrl);
  info = { url: serverUrl, voice: r.voice, at: Date.now(), ttl: r.ok ? 5 * 60e3 : 30e3 };
  return r.voice;
}

/** Whether the companion server offers a natural voice (Settings). Forces a fresh check. */
export async function naturalVoiceAvailable() {
  info = null;
  return naturalReady();
}

async function speakNatural(u: Utterance, line: string, opts: SpeakOptions, v: SpeakOptions['voice'] & {}) {
  const { serverUrl } = getState().settings;
  let url: string;
  try {
    url = await cloudSpeak(serverUrl, line, {
      voiceId: v.cloudVoiceId,
      mood: opts.mood,
      // the pace setting (0.8 / 0.95 / 1.1) as a gentle speed change; the mood adds its own
      speed: clamp(1 + ((v.rate ?? 0.95) - 0.95) * 0.6, 0.85, 1.15),
    });
  } catch (e) {
    // 503: the server has no voice service; anything else: it's unreachable. Use the phone for a while.
    if (info) info = { ...info, voice: false, at: Date.now(), ttl: /\b503\b/.test(String(e)) ? 5 * 60e3 : 30e3 };
    throw e;
  }
  if (u.done) return;

  await new Promise<void>((resolve, reject) => {
    const player = createAudioPlayer({ uri: url }, { updateInterval: 100, crossOrigin: 'anonymous' });
    u.player = player;
    u.settle = resolve;
    let started = false;
    const fail = () => {
      reject(new Error('playback failed'));
      release(u);
    };
    u.subs.push(
      player.addListener('playbackStatusUpdate', (st: AudioStatus) => {
        if (u.done) return;
        if ((st as AudioStatus & { error?: string }).error) return started ? finish(u) : fail();
        if (st.playing && !started) {
          started = true;
          clearTimeout(u.timer);
          resolve();
          opts.onStart?.();
        }
        if (st.didJustFinish) {
          if (!started) resolve();
          finish(u);
        }
      }),
    );
    try {
      // the mouth follows the voice (Android needs microphone permission for this; without it, it mimes)
      player.setAudioSamplingEnabled(true);
      u.subs.push(player.addListener('audioSampleUpdate', hear));
    } catch {}
    level = 0;
    player.play();
    // nothing after a few seconds: say it on the phone instead
    u.timer = setTimeout(() => !started && !u.done && fail(), 5000);
  });
}

// ------------------------------------------------------------------ lip-sync

let level = 0;
let heardAt = 0;
/** a running loudness reference, so quiet and loud voices both open the mouth fully */
let ref = 0.12;

function hear(sample: AudioSample) {
  const f = sample.channels[0]?.frames;
  if (!f?.length) return;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < f.length; i += 2) {
    sum += f[i] * f[i];
    n++;
  }
  const rms = Math.sqrt(sum / n);
  const now = Date.now();
  ref = Math.max(0.04, rms > ref ? rms : ref * Math.pow(0.5, (now - heardAt) / 4000));
  const target = Math.min(1, rms / (ref * 0.8));
  level += (target - level) * (target > level ? 0.65 : 0.4);
  heardAt = now;
}

/**
 * How open the mouth should be right now (0..1), following the natural voice's real loudness.
 * null when there's nothing live to follow (on-phone voice, or no audio samples): mime instead.
 */
export function getVoiceLevel(): number | null {
  return current?.player && Date.now() - heardAt < 250 ? level : null;
}

// ------------------------------------------------------------------ on-phone voice

async function speakDevice(u: Utterance, line: string, opts: SpeakOptions, v: SpeakOptions['voice'] & {}) {
  const voice = v.voiceId ?? (await bestDeviceVoice());
  if (u.done) return;
  u.device = true;
  const s = getState();
  const lastMood: Mood | undefined = s.moods[s.moods.length - 1]?.mood;
  // gentle pace changes only: slower when they're low, a touch brighter when they're happy
  let rate = v.rate ?? 0.95;
  if (lastMood && ['sad', 'lonely', 'anxious', 'tired'].includes(lastMood)) rate *= 0.94;
  else if (lastMood === 'joyful') rate *= 1.03;
  rate *= 0.98 + s.character.personality.chattiness * 0.04;
  Speech.speak(line, {
    voice,
    rate,
    pitch: 1,
    onStart: () => {
      if (!u.done) opts.onStart?.();
    },
    onDone: () => finish(u),
    onStopped: () => finish(u),
    onError: () => finish(u),
  });
}

export interface DeviceVoice {
  id: string;
  name: string;
  /** e.g. "Indian English · enhanced" */
  detail: string;
}

/** English voices on this phone, best first; novelty and robotic voices left out. */
export async function listDeviceVoices(): Promise<DeviceVoice[]> {
  let all: Speech.Voice[] = [];
  try {
    all = await Speech.getAvailableVoicesAsync();
  } catch {}
  const seen = new Set<string>();
  return all
    .map((v) => ({ v, s: scoreVoice(v) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .map(({ v, s }) => {
      const name = prettyName(v);
      const accent = ACCENT[normLang(v.language)] ?? 'English';
      return { id: v.identifier, name, detail: s >= 35 ? `${accent} · enhanced` : accent, key: `${name}|${accent}` };
    })
    .filter((x) => !seen.has(x.key) && !!seen.add(x.key))
    .map(({ id, name, detail }) => ({ id, name, detail }));
}

let best: Promise<string | undefined> | null = null;
/** The best voice on this phone, chosen once (web voices can arrive late, so an empty list isn't kept). */
function bestDeviceVoice() {
  best ??= listDeviceVoices().then((list) => {
    if (!list.length) best = null;
    return list[0]?.id;
  });
  return best;
}

const ACCENT: Record<string, string> = {
  'en-in': 'Indian English',
  'en-gb': 'British English',
  'en-us': 'American English',
  'en-au': 'Australian English',
  'en-ie': 'Irish English',
  'en-za': 'South African English',
  'en-nz': 'New Zealand English',
  'en-ca': 'Canadian English',
};
const normLang = (l?: string) => (l ?? '').toLowerCase().replace('_', '-');
/** Apple's joke voices (Bubbles, Zarvox…) and the old robotic "Eloquence" ones */
const NOVELTY =
  /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|pipe organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy|princess|deranged|hysterical|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

function scoreVoice(v: Speech.Voice) {
  const id = v.identifier.toLowerCase();
  const name = (v.name ?? '').toLowerCase();
  const lang = normLang(v.language);
  if (!lang.startsWith('en')) return -1;
  if (NOVELTY.test(v.name ?? '') || id.includes('speech.synthesis.voice') || id.includes('eloquence')) return -1;
  let s = lang === 'en-in' ? 30 : ACCENT[lang] ? 10 : 5;
  if (id.includes('premium') || name.includes('premium')) s += 50; // iOS / macOS downloadable voices
  if (v.quality === Speech.VoiceQuality.Enhanced || id.includes('enhanced') || name.includes('enhanced')) s += 35;
  if (name.includes('natural') || name.includes('neural')) s += 55; // Edge's neural voices
  if (name.includes('google')) s += 20; // Chrome
  if (id.includes('compact')) s -= 10;
  if (id.includes('network')) s -= 4; // Android: prefer voices that also work offline
  return s;
}

/** "en-in-x-ene-local" (Android) → "Voice E"; Apple and browser voices keep their names. */
function prettyName(v: Speech.Voice) {
  const m = /^[a-z]{2,3}-[a-z]{2}-x-([a-z]{3})-(local|network)$/i.exec(v.identifier);
  if (m) return `Voice ${m[1].slice(-1).toUpperCase()}`;
  return (v.name ?? v.identifier)
    .replace(/^(Microsoft|Google)\s+/i, '')
    .replace(/\s*\(.*\)\s*$/, '')
    .replace(/\s+Online$/i, '')
    .replace(/\s+-\s+English.*$/i, '');
}

// ------------------------------------------------------------------ helpers

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** What should be said out loud: no emoji, markdown or links. */
function forSpeech(t: string) {
  return t
    .replace(/https?:\/\/\S+/g, 'the link')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}✓]/gu, '')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
