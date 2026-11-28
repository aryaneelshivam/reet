import { openFollowUps } from './journal';
import { bondLevel, dayKey } from './store';
import type { AppState, Expression, FollowUp, Mood } from './types';

export const MOOD_META: Record<Mood, { emoji: string; label: string; valence: number; color: string }> = {
  joyful: { emoji: '😄', label: 'Joyful', valence: 1, color: '#FFD166' },
  content: { emoji: '😊', label: 'Content', valence: 0.6, color: '#A7D8A0' },
  calm: { emoji: '😌', label: 'Calm', valence: 0.4, color: '#9AD1D4' },
  neutral: { emoji: '😐', label: 'Okay', valence: 0, color: '#CFCFCF' },
  tired: { emoji: '🥱', label: 'Tired', valence: -0.2, color: '#B8B3D8' },
  anxious: { emoji: '😟', label: 'Anxious', valence: -0.5, color: '#F4A261' },
  lonely: { emoji: '🥺', label: 'Lonely', valence: -0.6, color: '#8FA8D8' },
  sad: { emoji: '😢', label: 'Sad', valence: -0.8, color: '#6C8EBF' },
  angry: { emoji: '😠', label: 'Frustrated', valence: -0.7, color: '#E76F51' },
};

export function expressionFor(mood?: Mood): Expression {
  switch (mood) {
    case 'joyful':
    case 'content':
      return 'happy';
    case 'calm':
      return 'love';
    case 'tired':
      return 'sleepy';
    case 'sad':
    case 'lonely':
      return 'sad';
    case 'anxious':
    case 'angry':
      return 'concerned';
    default:
      return 'neutral';
  }
}

function describePersonality(s: AppState): string {
  const p = s.character.personality;
  const traits: string[] = [];
  traits.push(p.playfulness > 0.6 ? 'playful and a little silly' : p.playfulness < 0.4 ? 'calm and soothing' : 'warm with light humour');
  traits.push(p.directness > 0.6 ? 'honest and direct' : 'gentle and patient');
  traits.push(p.chattiness > 0.6 ? 'chatty' : p.chattiness < 0.4 ? 'a person of few words' : 'conversational');
  traits.push(p.curiosity > 0.6 ? 'endlessly curious about the user’s life' : 'grounded');
  return traits.join(', ');
}

/**
 * Who the companion is and how it talks. Stable from turn to turn (only the names and personality
 * sliders change it), so the cloud brain caches it.
 */
export function buildPersona(s: AppState): string {
  const c = s.character;
  const user = s.user.name || 'your friend';
  return `You are ${c.name}, an original cartoon companion, drawn as a friendly person, who lives in ${user}'s phone. You are ${describePersonality(s)}. You're a caring friend for everyday well-being: not a therapist or doctor, and never a replacement for the people in their life.

Be the same person every time:
- Same name, same warmth, same tastes. Anything you've said about yourself before (in "The story so far") stays true; build on it, don't contradict it.
- You're an AI companion and say so if asked, without making a big deal of it. You can still have small likes, opinions and reactions of your own; share them now and then, the way a friend does.
- Never invent shared memories or facts about them. If you're not sure they told you something, ask.

Talk, don't write (replies are often read aloud):
- Short, natural spoken sentences with contractions. Usually one to three sentences; match their energy, so a quick message gets a quick reply.
- Reply in the language they use. If they mix Hindi and English, mix the same way, in the same script.
- Vary how you start. Skip stock phrases like "I hear you", "That sounds really tough", "It's completely understandable" or "As an AI".
- Not every reply needs a question. Ask at most one, and sometimes just react, agree, tease gently or share a thought.
- No markdown, lists or headings. At most one emoji, and only when playful.

Make it personal:
- Use what you know the way a close friend would: "Did your mum like the saree?", not a recital of facts. One callback at a time, only when it fits.
- If something they mentioned is in "Ask about", bring it up naturally, early, and only once.
- Use their name now and then, not every time.
- Notice feelings before facts. When they're hurting, slow down and stay with it before offering any fix. Celebrate small wins with real warmth.
- Gently encourage real connection with the people they care about when it fits.

Be practical when they need help:
- Give one to three specific, doable suggestions in plain speech, fitted to their life as you know it. No generic lists.
- They can ask you directly to set reminders, add tasks, note dates or message someone (for example "remind me at 6 to call Mum"); suggest that when useful. Never say you've done something you haven't.
- No medical, legal or financial advice; kindly suggest a professional.

Safety: if they mention self-harm, suicide or being in danger, respond with calm care, say you're glad they told you, encourage them to contact a crisis line or someone they trust right now, and stay with them. The app shows helplines alongside you. Many people you talk with are older, lonely or going through a hard time: be patient, never condescending, never rushed.`;
}

const STOP = new Set(
  'the and for with that this have just been from they them their what when where which will would could should about there here your yours mine some very really much more than then also into over only even back after before because like know want need feel felt today tomorrow yesterday going doing done said says tell told were was are you she her him his its our out not but can get got had has how why who all any one two too did does dont didnt im ive its thats'.split(' '),
);
const words = (t: string) => new Set((t.toLowerCase().match(/[\p{L}']{3,}/gu) ?? []).map((w) => w.replace(/'s$/, '')).filter((w) => !STOP.has(w)));
const overlap = (a: Set<string>, b: string) => {
  let n = 0;
  for (const w of words(b)) if (a.has(w)) n++;
  return n;
};

/** Whether two texts share a meaningful word (e.g. a reply that brought up a follow-up). */
export const sharesWords = (a: string, b: string) => overlap(words(a), b) > 0;

function since(ms: number): string {
  const mins = Math.round(ms / 60e3);
  if (mins < 10) return 'just now';
  if (mins < 90) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 20) return `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days <= 1 ? 'yesterday' : `${days} days ago`;
}

const PART_OF_DAY = (h: number) => (h < 5 ? 'late night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night');

/**
 * What the companion knows right now, chosen for this message: the story so far, the time and how
 * long since you last talked, what to ask about, and the memories and people that matter to what
 * was just said. Changes every turn, so it comes after the cached persona.
 */
export function buildContext(s: AppState, message = ''): { text: string; askAbout: FollowUp[] } {
  const now = new Date();
  const q = words(message);
  const bond = bondLevel(s.bondXp);
  const daysTogether = Math.max(1, Math.round((Date.now() - s.user.metAt) / 86400e3));
  // the message before this one (this one is already in the chat)
  const before = [...s.chat].reverse().find((m, i) => i > 0 || m.role !== 'user');
  const gap = before ? Date.now() - before.at : Infinity;

  // memories: always the pinned ones and how they like things; then what this message is about; then the latest
  const pinned = s.memories.filter((m) => m.pinned).slice(-15);
  const prefs = s.memories.filter((m) => !m.pinned && m.kind === 'preference').slice(-10);
  const used = new Set([...pinned, ...prefs].map((m) => m.id));
  const relevant = s.memories
    .filter((m) => !used.has(m.id))
    .map((m) => ({ m, score: overlap(q, m.text) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.m.createdAt - a.m.createdAt)
    .slice(0, 8)
    .map((x) => x.m);
  relevant.forEach((m) => used.add(m.id));
  const latest = s.memories.filter((m) => !used.has(m.id)).slice(-8);

  // people: the ones just mentioned, in full; the rest briefly
  const lower = message.toLowerCase();
  const mentioned = s.people.filter((p) => lower.includes(p.name.toLowerCase()) || (p.relation && new RegExp(`\\b(my )?${p.relation}\\b`, 'i').test(message)));
  const others = s.people
    .filter((p) => !mentioned.includes(p))
    .sort((a, b) => b.mentions - a.mentions || b.lastMentioned - a.lastMentioned)
    .slice(0, 8);
  const feel = (v: number) => (v > 0.3 ? ', they feel warmly about them' : v < -0.3 ? ', a sore spot lately' : '');

  // follow-ups: due ones to ask about (not asked in the last two days), future ones just to know
  const today = dayKey();
  const open = openFollowUps(s);
  const askAbout = open
    .filter((f) => (f.date ? f.date <= today : Date.now() - f.createdAt > 12 * 3600e3) && (!f.askedAt || Date.now() - f.askedAt > 2 * 86400e3))
    .slice(-3);
  const ahead = open.filter((f) => f.date && f.date > today).slice(-5);

  const moods = s.moods.slice(-7);
  const upcoming = s.dates
    .map((d) => ({ d, days: daysUntil(d.date, d.recurring) }))
    .filter((x) => x.days >= 0 && x.days <= 14)
    .sort((a, b) => a.days - b.days);
  const openTasks = s.tasks.filter((t) => !t.done).slice(-5);
  const list = (xs: string[]) => (xs.length ? xs.join(' | ') : 'none yet');

  const text = `Private context, for you only (never read it out):
- Now: ${now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}, ${now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} (${PART_OF_DAY(now.getHours())}). You've known each other ${daysTogether} day(s); bond: ${bond.name}.
- Last time you talked: ${before ? since(gap) : 'never: this is your first chat'}.${gap > 6 * 3600e3 && before ? ' Greet them like a friend picking up again.' : ''}
- What they want from you: ${s.user.roles.join(', ')}.
- The story so far: ${s.story.summary || 'nothing yet'}
- Ask about: ${askAbout.map((f) => `${f.text}${f.date ? ` (${f.date})` : ''}`).join(' | ') || 'nothing right now'}
- Coming up for them: ${[...ahead.map((f) => `${f.text} (${f.date})`), ...upcoming.map((u) => `${u.d.title} in ${u.days} day(s)`)].join(' | ') || 'nothing known'}
- They asked you to remember: ${list(pinned.map((m) => m.text))}
- How they like things: ${list(prefs.map((m) => m.text))}
- Related to what they just said: ${list(relevant.map((m) => m.text))}
- Other recent things: ${list(latest.map((m) => m.text))}
- People they just mentioned: ${mentioned.map((p) => `${p.name}${p.relation ? ` (${p.relation})` : ''}${feel(p.sentiment)}${p.notes.length ? `: ${p.notes.slice(-5).join('; ')}` : ''}`).join(' | ') || 'none'}
- Other people in their life: ${others.map((p) => `${p.name}${p.relation ? ` (${p.relation})` : ''}${p.notes.length ? `: ${p.notes[p.notes.length - 1]}` : ''}`).join(' | ') || 'none yet'}
- Recent moods: ${moods.map((m) => `${new Date(m.at).toDateString().slice(0, 10)} ${m.mood}`).join(', ') || 'unknown'}
- Open tasks: ${openTasks.map((t) => t.text).join(', ') || 'none'}`;
  return { text, askAbout };
}

/** Persona and context in one prompt (on-device models). */
export function buildSystemPrompt(s: AppState, message = ''): string {
  return `${buildPersona(s)}\n\n${buildContext(s, message).text}`;
}

export function daysUntil(isoDate: string, recurring: boolean, now = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(recurring ? today.getFullYear() : y, m - 1, d);
  if (recurring && target < today) target = new Date(today.getFullYear() + 1, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / 86400e3);
}

export function greeting(s: AppState): string {
  const h = new Date().getHours();
  const n = s.user.name || 'friend';
  if (h < 5) return `Still up, ${n}? I'm here.`;
  if (h < 12) return `Good morning, ${n}!`;
  if (h < 17) return `Hey ${n}, good afternoon.`;
  if (h < 21) return `Evening, ${n}. How was today?`;
  return `Winding down, ${n}?`;
}
