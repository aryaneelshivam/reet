/**
 * Companion server: a thin proxy that keeps API keys off the phone.
 *
 *   POST /chat     { system, context?, messages }     -> { text }   (system = stable persona, cached; context = this turn's)
 *   POST /extract  { text, knownPeople, today, previous?, openFollowUps? } -> Extraction (ambient journaling)
 *   POST /summarize { previous, user, companion, messages } -> { summary }  (the running "story so far")
 *   GET  /voices                                       -> { voices: [{ id, name, accent, gender, description }] }
 *   POST /speak    { text, voiceId?, mood?, speed? }   -> { url }  (starts natural speech; audio streams from url)
 *   GET  /audio/:id                                    -> audio/mpeg, streamed as it is generated
 *   GET  /health                                       -> { ok, model, voice }
 *
 * Credentials: ANTHROPIC_API_KEY (or any credential the SDK resolves, e.g. `ant auth login`) for
 * the brain; ELEVENLABS_API_KEY for the natural voice. Either works without the other.
 * Voice options: ELEVENLABS_VOICE_ID (default voice), ELEVENLABS_MODEL (default eleven_v4_turbo),
 * ELEVENLABS_API_BASE (e.g. https://api.in.residency.elevenlabs.io for data residency in India).
 * Optional: COMPANION_TOKEN — if set, requests must send `authorization: Bearer <token>`.
 * Rate limits (on by default, for a server on the internet): per device (the app's
 * `x-companion-device` id) RATE_DEVICE_MINUTE / RATE_DEVICE_DAY, and a looser per-IP cap
 * RATE_IP_MINUTE / RATE_IP_DAY (many phones can share one mobile-network IP). 0 turns one off.
 * Keys can live in server/.env (copy .env.example); `npm start` loads it, and variables already set
 * in the shell take precedence.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { z } from 'zod';

/**
 * An environment variable, or undefined when it's blank or still a placeholder copied from
 * .env.example ("your-anthropic-api-key"), so a copied example file means "key not set".
 */
function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  if (!v || /^(your[-_]|<.*>$|changeme$|placeholder$)/i.test(v)) return undefined;
  return v;
}
// the SDK reads ANTHROPIC_API_KEY itself: drop a placeholder so it isn't sent as a key
if (process.env.ANTHROPIC_API_KEY !== undefined && !env('ANTHROPIC_API_KEY')) delete process.env.ANTHROPIC_API_KEY;

const MODEL = env('COMPANION_MODEL') ?? 'claude-sonnet-5-5';
const PORT = Number(env('PORT') ?? 8787);
const TOKEN = env('COMPANION_TOKEN');
const num = (v: string | undefined, d: number) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const LIMITS = {
  device: { minute: num(env('RATE_DEVICE_MINUTE'), 40), day: num(env('RATE_DEVICE_DAY'), 1500) },
  ip: { minute: num(env('RATE_IP_MINUTE'), 300), day: num(env('RATE_IP_DAY'), 15000) },
};
// Refusal fallback: if the primary model declines, the API reroutes by refusal category.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

const client = new Anthropic();
/**
 * The server starts and answers without any keys: Claude features then reply 503 "key not set",
 * and the app falls back to its on-device and offline brains (and shows that the key isn't set).
 */
const CLAUDE_KEY = !!(env('ANTHROPIC_API_KEY') || env('ANTHROPIC_AUTH_TOKEN'));
const needClaude = () => {
  if (!CLAUDE_KEY) throw new HttpError(503, 'key not set: ANTHROPIC_API_KEY');
};

const ChatBody = z.object({
  system: z.string().max(20000),
  context: z.string().max(20000).optional(),
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .min(1)
    .max(30),
});

const ExtractBody = z.object({
  text: z.string().max(4000),
  knownPeople: z.array(z.string()).max(200).default([]),
  today: z.string(),
  /** the companion's line the user is answering */
  previous: z.string().max(4000).optional(),
  openFollowUps: z.array(z.string().max(300)).max(20).default([]),
});

const SummarizeBody = z.object({
  previous: z.string().max(8000).default(''),
  user: z.string().max(100),
  companion: z.string().max(100),
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000), at: z.string().max(40) }))
    .min(1)
    .max(150),
});

const Mood = z.enum(['joyful', 'content', 'calm', 'neutral', 'tired', 'anxious', 'sad', 'angry', 'lonely']);
const Extraction = z.object({
  mood: z.object({ mood: Mood, intensity: z.number().int().min(1).max(5) }).nullable(),
  people: z.array(
    z.object({
      name: z.string(),
      relation: z.string().nullable(),
      fact: z.string().nullable(),
      sentiment: z.number().min(-1).max(1).nullable(),
    }),
  ),
  dates: z.array(
    z.object({
      title: z.string(),
      date: z.string().describe('YYYY-MM-DD; for recurring dates use the next occurrence'),
      kind: z.enum(['birthday', 'anniversary', 'milestone', 'event']),
      person: z.string().nullable(),
    }),
  ),
  memories: z.array(z.object({ text: z.string(), kind: z.enum(['fact', 'preference', 'event', 'feeling', 'goal']) })),
  habits: z.array(z.string()),
  followUps: z.array(
    z.object({
      text: z.string().describe('short third-person note, e.g. "Job interview at the bank"'),
      date: z.string().nullable().describe('YYYY-MM-DD when it happens, if known'),
    }),
  ),
  resolved: z.array(z.number().int()).describe('numbers of open follow-ups the user has now told you how they went'),
});

const EXTRACT_SYSTEM = `You are the quiet journaling layer of a well-being companion app. From ONE thing the user said, extract only what is clearly stated:
- mood: the user's own current feeling, or null if none is expressed.
- people: people in the user's life who are mentioned (use their name, or a family title like "Mum" if no name). "fact" is a short third-person note about them worth remembering. sentiment is how the user seems to feel about them right now.
- dates: birthdays, anniversaries, or upcoming events with a resolvable date.
- memories: short third-person notes worth remembering about the user (preferences, goals, upcoming events). Skip small talk. Never store sensitive identifiers (ID numbers, passwords, card numbers).
- habits: short names of healthy habits the user says they did today (e.g. "Walk", "Meditate", "Read", "Exercise").
- followUps: things coming up for the user that a caring friend would ask about afterwards (an interview, a doctor's visit, a trip, a difficult conversation, a big day). Not routine chores or reminders.
- resolved: numbers of the open follow-ups (listed in the request) that the user has now said how they went.
Use the companion's previous line only to understand short answers ("yes", "it went well"). Return empty arrays when nothing applies. Do not invent details.`;

const SUMMARIZE_SYSTEM = `You keep the long-term memory of a personal companion app: a running "story so far" of the relationship between the user and their companion, written for the companion to read before each conversation.
Update the previous story with the new messages. Write in plain third person, in short paragraphs, at most about 350 words. Keep:
- what is going on in the user's life and how they've been feeling over time, with rough dates
- people who matter and what's happening with them
- what the user likes, how they like to be talked to, their routines, jokes and nicknames you share
- what the companion has said about itself (its likes, opinions, promises), so it stays consistent
- anything still unresolved that would be worth coming back to
Drop small talk and anything outdated. Never include ID numbers, passwords or card details. Return only the story.`;

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 200_000) throw new HttpError(413, 'body too large');
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization, x-companion-device',
  });
  res.end(JSON.stringify(body));
}

const GENTLE_FALLBACK = "I'm here with you. I didn't quite manage a good answer just now. Could you tell me a little more?";

async function chat(body: z.infer<typeof ChatBody>) {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 1024,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    // Chat replies are short and latency-sensitive; low effort keeps them quick.
    output_config: { effort: 'low' },
    // The persona is stable across turns and cached; this turn's context follows it.
    system: [
      { type: 'text', text: body.system, cache_control: { type: 'ephemeral' } },
      ...(body.context ? [{ type: 'text' as const, text: body.context }] : []),
    ],
    messages: body.messages,
  });
  if (response.stop_reason === 'refusal') return { text: GENTLE_FALLBACK };
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  return { text: text || GENTLE_FALLBACK };
}

async function extract(body: z.infer<typeof ExtractBody>) {
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 2048,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(Extraction) },
    system: EXTRACT_SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          `Today is ${body.today}. People already known: ${body.knownPeople.join(', ') || 'none'}.`,
          `Open follow-ups: ${body.openFollowUps.map((f, i) => `${i + 1}. ${f}`).join(' ') || 'none'}`,
          body.previous ? `The companion had just said:\n"""${body.previous}"""` : '',
          `The user said:\n"""${body.text}"""`,
        ]
          .filter(Boolean)
          .join('\n\n'),
      },
    ],
  });
  const out = response.stop_reason === 'refusal' ? null : response.parsed_output;
  if (!out) return { people: [], dates: [], memories: [], habits: [], followUps: [], resolved: [] };
  // Match the app's Extraction shape (undefined instead of null).
  return {
    mood: out.mood ?? undefined,
    people: out.people.map((p) => ({ name: p.name, relation: p.relation ?? undefined, fact: p.fact ?? undefined, sentiment: p.sentiment ?? undefined })),
    dates: out.dates.map((d) => ({ ...d, person: d.person ?? undefined })),
    memories: out.memories,
    habits: out.habits,
    followUps: out.followUps.map((f) => ({ text: f.text, date: f.date ?? undefined })),
    resolved: out.resolved,
  };
}

async function summarize(body: z.infer<typeof SummarizeBody>) {
  const transcript = body.messages.map((m) => `[${m.at}] ${m.role === 'user' ? body.user : body.companion}: ${m.content}`).join('\n');
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 2048,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: SUMMARIZE_SYSTEM,
    messages: [
      {
        role: 'user',
        content: `The user is ${body.user}; the companion is ${body.companion}.\n\nPrevious story:\n${body.previous || '(none yet)'}\n\nNew messages:\n${transcript}`,
      },
    ],
  });
  if (response.stop_reason === 'refusal') return { summary: body.previous };
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  return { summary: text || body.previous };
}

// ---------------------------------------------------------------- natural voice (ElevenLabs)

const XI_KEY = env('ELEVENLABS_API_KEY');
const XI_BASE = (env('ELEVENLABS_API_BASE') ?? 'https://api.elevenlabs.io').replace(/\/$/, '');
/** eleven_v4_turbo: the most expressive real-time model; eleven_flash_v2_5 is the fastest */
const XI_MODEL = env('ELEVENLABS_MODEL') ?? 'eleven_v4_turbo';

interface VoiceInfo {
  id: string;
  name: string;
  accent?: string;
  gender?: string;
  description?: string;
  /** ElevenLabs' own built-in voices; the only ones free plans can use through the API */
  builtIn: boolean;
}
let voiceCache: { at: number; list: VoiceInfo[] } | null = null;
let defaultVoice = env('ELEVENLABS_VOICE_ID');

async function listVoices(): Promise<VoiceInfo[]> {
  if (!XI_KEY) return [];
  if (voiceCache && Date.now() - voiceCache.at < 10 * 60e3) return voiceCache.list;
  const res = await fetch(`${XI_BASE}/v2/voices?page_size=100`, { headers: { 'xi-api-key': XI_KEY } });
  if (!res.ok) throw new HttpError(502, `voice service ${res.status}`);
  const data = (await res.json()) as { voices?: { voice_id: string; name: string; category?: string; labels?: Record<string, string>; description?: string | null }[] };
  const list = (data.voices ?? []).map((v) => ({
    id: v.voice_id,
    name: v.name,
    accent: v.labels?.accent,
    gender: v.labels?.gender,
    description: v.description ?? v.labels?.description ?? undefined,
    builtIn: v.category === 'premade',
  }));
  // built-in voices first: they work on every plan
  list.sort((a, b) => Number(b.builtIn) - Number(a.builtIn));
  voiceCache = { at: Date.now(), list };
  return list;
}

/**
 * When the app hasn't chosen: ELEVENLABS_VOICE_ID, else an Indian-accented voice, else the first one,
 * preferring built-in voices (library voices need a paid plan).
 */
async function fallbackVoice(): Promise<string | undefined> {
  if (defaultVoice) return defaultVoice;
  const list = await listVoices();
  const indian = (v: VoiceInfo) => /indian|hindi/i.test(`${v.accent ?? ''} ${v.description ?? ''} ${v.name}`);
  defaultVoice = (list.find((v) => v.builtIn && indian(v)) ?? list.find((v) => v.builtIn) ?? list.find(indian) ?? list[0])?.id;
  return defaultVoice;
}

const SpeakBody = z.object({
  text: z.string().trim().min(1).max(2500),
  voiceId: z.string().max(64).optional(),
  mood: z.enum(['happy', 'neutral', 'sad', 'surprised', 'sleepy', 'love', 'thinking', 'concerned']).optional(),
  /** the user's chosen pace, 1 = normal */
  speed: z.number().min(0.7).max(1.2).optional(),
});

/**
 * How the voice carries each mood. Lower stability = livelier and more varied; higher = calmer
 * and steadier. `style` stays 0: it adds latency, and these voices are expressive enough.
 */
const MOOD_VOICE: Record<string, { stability: number; speed: number }> = {
  happy: { stability: 0.38, speed: 1.03 },
  love: { stability: 0.45, speed: 0.98 },
  surprised: { stability: 0.35, speed: 1.04 },
  neutral: { stability: 0.5, speed: 1 },
  thinking: { stability: 0.55, speed: 0.97 },
  concerned: { stability: 0.62, speed: 0.95 },
  sad: { stability: 0.7, speed: 0.92 },
  sleepy: { stability: 0.72, speed: 0.9 },
};

/** A clip being generated: chunks arrive from the voice service and stream on to the app. */
interface Clip {
  chunks: Buffer[];
  type: string;
  done: boolean;
  failed: boolean;
  at: number;
  key: string;
  wake: Set<() => void>;
}
const clips = new Map<string, Clip>();
const clipByKey = new Map<string, string>();
const notify = (c: Clip) => [...c.wake].forEach((w) => w());
const nextChange = (c: Clip) =>
  new Promise<void>((resolve) => {
    const w = () => {
      c.wake.delete(w);
      resolve();
    };
    c.wake.add(w);
  });

function sweepClips() {
  const now = Date.now();
  for (const [id, c] of clips) {
    if (now - c.at > 15 * 60e3 || clips.size > 200) {
      clips.delete(id);
      clipByKey.delete(c.key);
    }
  }
}

/** Starts (or reuses) a clip and resolves once its first audio has arrived, so failures surface here. */
async function speak(body: z.infer<typeof SpeakBody>) {
  if (!XI_KEY) throw new HttpError(503, 'key not set: ELEVENLABS_API_KEY');
  const voice = body.voiceId || (await fallbackVoice());
  if (!voice) throw new HttpError(503, 'no voice available');
  const m = MOOD_VOICE[body.mood ?? 'neutral'] ?? MOOD_VOICE.neutral;
  const voice_settings = { stability: m.stability, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed: Math.min(1.2, Math.max(0.7, (body.speed ?? 1) * m.speed)) };
  const key = JSON.stringify([voice, XI_MODEL, voice_settings, body.text]);

  const cached = clipByKey.get(key);
  if (cached && clips.get(cached) && !clips.get(cached)!.failed) return { url: `/audio/${cached}` };

  sweepClips();
  const id = randomUUID();
  const clip: Clip = { chunks: [], type: 'audio/mpeg', done: false, failed: false, at: Date.now(), key, wake: new Set() };
  clips.set(id, clip);
  clipByKey.set(key, id);

  void (async () => {
    try {
      const res = await fetch(`${XI_BASE}/v1/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': XI_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({ text: body.text, model_id: XI_MODEL, voice_settings }),
      });
      if (!res.ok || !res.body) throw new Error(`voice service ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
      clip.type = res.headers.get('content-type')?.split(';')[0] || 'audio/mpeg';
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        clip.chunks.push(Buffer.from(chunk));
        notify(clip);
      }
    } catch (e) {
      clip.failed = true;
      console.error('[voice]', (e as Error).message);
    } finally {
      clip.done = true;
      notify(clip);
    }
  })();

  while (!clip.chunks.length && !clip.done) await nextChange(clip);
  if (!clip.chunks.length) {
    clips.delete(id);
    clipByKey.delete(key);
    throw new HttpError(502, 'the voice service could not speak that');
  }
  return { url: `/audio/${id}` };
}

/** Streams a clip while it is still being generated; once complete, also answers byte-range requests (iOS asks for them). */
async function streamAudio(id: string, req: IncomingMessage, res: ServerResponse) {
  const clip = clips.get(id);
  if (!clip) throw new HttpError(404, 'not found');
  const headers = { 'content-type': clip.type, 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
  // "bytes=0-" (Chrome, Android) just means "from the start": stream it without waiting.
  const fromStart = !!range && Number(range[1] || -1) === 0 && !range[2];
  if (range && !(fromStart && !clip.done)) {
    while (!clip.done) await nextChange(clip);
    const all = Buffer.concat(clip.chunks);
    const start = range[1] ? Number(range[1]) : Math.max(0, all.length - Number(range[2] || 0));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), all.length - 1) : all.length - 1;
    if (start >= all.length || start > end) {
      res.writeHead(416, { ...headers, 'content-range': `bytes */${all.length}` });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${all.length}`, 'content-length': end - start + 1 });
    return res.end(all.subarray(start, end + 1));
  }
  res.writeHead(200, headers);
  let i = 0;
  for (;;) {
    while (i < clip.chunks.length) res.write(clip.chunks[i++]);
    if (clip.done) break;
    await nextChange(clip);
  }
  res.end();
}

// ---------------------------------------------------------------- rate limits

/**
 * Fixed-window counters in memory (the server runs as one machine). They cap what one phone, or
 * one network, can spend of the Claude and voice keys; the app falls back to its offline brain
 * and the phone's voice while it's limited.
 */
const windows = new Map<string, { start: number; count: number }>();
function over(key: string, limit: number, ms: number): boolean {
  if (!limit) return false;
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= ms) {
    windows.set(key, { start: now, count: 1 });
    return false;
  }
  w.count++;
  return w.count > limit;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, w] of windows) if (now - w.start > 24 * 3600e3) windows.delete(k);
}, 10 * 60e3).unref();

/** Fly puts the caller's address in Fly-Client-IP; elsewhere, the first X-Forwarded-For hop. */
function clientIp(req: IncomingMessage): string {
  const fly = req.headers['fly-client-ip'];
  if (typeof fly === 'string' && fly) return fly;
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress ?? 'unknown';
}

function checkRate(req: IncomingMessage) {
  const ip = clientIp(req);
  const raw = req.headers['x-companion-device'];
  const device = typeof raw === 'string' && /^[\w-]{8,64}$/.test(raw) ? raw : `ip:${ip}`;
  const MIN = 60e3;
  const DAY = 24 * 3600e3;
  if (over(`d:m:${device}`, LIMITS.device.minute, MIN) || over(`i:m:${ip}`, LIMITS.ip.minute, MIN)) throw new HttpError(429, 'slow down: too many requests this minute');
  if (over(`d:d:${device}`, LIMITS.device.day, DAY) || over(`i:d:${ip}`, LIMITS.ip.day, DAY)) throw new HttpError(429, 'daily limit reached');
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    // chat / voice: whether the Claude and ElevenLabs keys are set (the app shows "key not set" otherwise)
    if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, model: MODEL, chat: CLAUDE_KEY, voice: !!XI_KEY });
    // audio is fetched by the player, which can't add headers: the clip id is the secret
    const audio = req.method === 'GET' && req.url?.startsWith('/audio/') ? req.url.slice(7).split('?')[0] : '';
    if (audio) return await streamAudio(audio, req, res);
    if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) throw new HttpError(401, 'unauthorized');
    // what costs money: Claude calls and starting speech (listing voices is cached and free)
    if (req.method === 'POST') checkRate(req);
    if (req.method === 'POST' && (req.url === '/chat' || req.url === '/summarize' || req.url === '/extract')) needClaude();
    if (req.method === 'POST' && req.url === '/chat') return send(res, 200, await chat(ChatBody.parse(await readJson(req))));
    if (req.method === 'POST' && req.url === '/summarize') return send(res, 200, await summarize(SummarizeBody.parse(await readJson(req))));
    if (req.method === 'POST' && req.url === '/extract') return send(res, 200, await extract(ExtractBody.parse(await readJson(req))));
    if (req.method === 'GET' && req.url === '/voices') return send(res, 200, { voice: !!XI_KEY, voices: await listVoices() });
    if (req.method === 'POST' && req.url === '/speak') return send(res, 200, await speak(SpeakBody.parse(await readJson(req))));
    throw new HttpError(404, 'not found');
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message });
    if (err instanceof z.ZodError) return send(res, 400, { error: 'invalid request', issues: err.issues });
    if (err instanceof Anthropic.RateLimitError) return send(res, 429, { error: 'rate limited' });
    if (err instanceof Anthropic.AuthenticationError) {
      console.error('[claude] authentication failed: check ANTHROPIC_API_KEY');
      return send(res, 500, { error: 'server has no valid Anthropic credentials' });
    }
    if (err instanceof Anthropic.APIError) {
      // the reason goes to the server log (e.g. `fly logs`); the app only needs the status
      console.error('[claude]', err.status, err.message);
      return send(res, 502, { error: `upstream ${err.status}` });
    }
    console.error(err);
    return send(res, 500, { error: 'internal error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Companion server on http://0.0.0.0:${PORT}`);
  console.log(`  Claude replies: ${CLAUDE_KEY ? `on (${MODEL})` : 'key not set (ANTHROPIC_API_KEY); the app uses its offline brain'}`);
  console.log(`  Natural voice:  ${XI_KEY ? `on (${XI_MODEL})` : 'key not set (ELEVENLABS_API_KEY); the app uses the device voice'}`);
  console.log(`  Access token:   ${TOKEN ? 'required' : 'not required (set COMPANION_TOKEN on a public server)'}`);
  console.log(`  Rate limits:    per device ${LIMITS.device.minute}/min ${LIMITS.device.day}/day · per IP ${LIMITS.ip.minute}/min ${LIMITS.ip.day}/day`);
});
