import type { Reaction, ReactionKind } from '../components/buddy/Buddy';
import { MOOD_WORDS } from './extract';
import type { Expression, Mood } from './types';

/**
 * Reads what someone is saying right now (the last sentence or so) and picks the face the
 * character should make while it listens: intent (a question, a surprise, affection) and
 * sentiment (happy, low, worried, tired). Fully on-device, so it works offline and instantly.
 */
export interface Feeling {
  expression: Expression;
  /** a one-off gesture for strong moments (a cheer for good news, comfort for hard things) */
  reaction?: ReactionKind;
  mood?: Mood;
}

const MOOD_FACE: Record<Mood, Expression> = {
  joyful: 'happy',
  content: 'happy',
  calm: 'love',
  neutral: 'neutral',
  tired: 'sleepy',
  anxious: 'concerned',
  lonely: 'sad',
  sad: 'sad',
  angry: 'concerned',
};

const AFFECTION = /\b(love|loved|miss(ed)?|grateful|thankful|thank you|beautiful|adore|hug(ged)?|cute|sweet|proud of)\b/i;
const SURPRISE = /\b(wow|whoa|omg|oh my god|can'?t believe|couldn'?t believe|suddenly|out of nowhere|no way|unbelievable|shocked|surprised?)\b|!{2,}/i;
const WONDER = /\?|\b(i wonder|wondering|why (did|do|does|is|was|would)|how (do|can|could|should)|not sure|maybe|should i|what if|confused)\b/i;
const BIG_WIN = /\b(got the job|passed|promoted|promotion|won|engaged|got married|it worked|finally did|nailed it)\b/i;
const HARD = /\b(passed away|died|funeral|lost my|broke up|diagnosed|hospital|accident|fired|laid off)\b/i;

export function readFeeling(text: string): Feeling {
  const t = text.slice(-220);
  if (!t.trim()) return { expression: 'neutral' };
  if (HARD.test(t)) return { expression: 'sad', reaction: 'comfort', mood: 'sad' };
  if (BIG_WIN.test(t)) return { expression: 'happy', reaction: 'cheer', mood: 'joyful' };
  // the last mood word said wins (people's feelings shift as they talk)
  let last: { mood: Mood; at: number } | undefined;
  for (const [mood, re] of MOOD_WORDS) {
    const g = new RegExp(re.source, 'gi');
    for (const m of t.matchAll(g)) if (!last || (m.index ?? 0) >= last.at) last = { mood, at: m.index ?? 0 };
  }
  if (SURPRISE.test(t.slice(-80))) return { expression: 'surprised', mood: last?.mood };
  if (AFFECTION.test(t.slice(-120))) return { expression: 'love', mood: last?.mood ?? 'content' };
  if (last) return { expression: MOOD_FACE[last.mood], mood: last.mood, reaction: last.mood === 'joyful' ? 'sparkle' : last.mood === 'sad' || last.mood === 'lonely' ? 'comfort' : undefined };
  if (WONDER.test(t.slice(-100))) return { expression: 'thinking' };
  return { expression: 'neutral' };
}

/** The overall mood of a whole note: the most common one among its sentences. */
export function noteMood(text: string): Mood | undefined {
  const count = new Map<Mood, number>();
  // on a tie, how it ended counts a little more
  text.split(/(?<=[.!?])\s+/).forEach((s, i) => {
    const m = readFeeling(s).mood;
    if (m) count.set(m, (count.get(m) ?? 0) + 1 + i * 0.01);
  });
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export const reactionOf = (kind: ReactionKind): Reaction => ({ kind, key: Date.now() });
