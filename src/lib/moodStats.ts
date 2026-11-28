import { MOOD_META } from './persona';
import { dayKey } from './store';
import type { AppState, Mood, MoodEntry } from './types';

/**
 * The mood journal's numbers, all worked out on the phone from what's already logged: check-ins,
 * moods noticed in chat and voice, and dictated notes (each note's sentiment is logged when it's
 * saved). A day's score is the intensity-weighted average of its moods on a -1 (low) .. 1 (good)
 * scale, and its "predicted mood" is the mood that weighed most that day.
 */
export interface Day {
  key: string;
  date: Date;
  /** -1..1, or null when nothing was logged */
  score: number | null;
  mood?: Mood;
  count: number;
  /** where the day's signals came from */
  sources: Partial<Record<MoodEntry['source'], number>>;
}

const weight = (m: MoodEntry) => 0.5 + m.intensity / 5;

export function byDay(s: AppState): Map<string, MoodEntry[]> {
  const map = new Map<string, MoodEntry[]>();
  for (const m of s.moods) {
    const k = dayKey(m.at);
    const list = map.get(k);
    if (list) list.push(m);
    else map.set(k, [m]);
  }
  return map;
}

function summarise(key: string, date: Date, list: MoodEntry[] = []): Day {
  if (!list.length) return { key, date, score: null, count: 0, sources: {} };
  let sum = 0;
  let w = 0;
  const moodW = new Map<Mood, number>();
  const sources: Day['sources'] = {};
  for (const m of list) {
    const k = weight(m);
    sum += MOOD_META[m.mood].valence * k;
    w += k;
    moodW.set(m.mood, (moodW.get(m.mood) ?? 0) + k);
    sources[m.source] = (sources[m.source] ?? 0) + 1;
  }
  const mood = [...moodW.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return { key, date, score: sum / w, mood, count: list.length, sources };
}

/** The last `n` days, oldest first (today last). */
export function lastDays(s: AppState, n: number): Day[] {
  const map = byDay(s);
  const out: Day[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    out.push(summarise(key, d, map.get(key)));
  }
  return out;
}

/** The mood nearest a score: what we'd call a day that averaged out there. */
export function moodFor(score: number): Mood {
  const order: Mood[] = ['joyful', 'content', 'calm', 'neutral', 'tired', 'anxious', 'lonely', 'angry', 'sad'];
  return order.reduce((best, m) => (Math.abs(MOOD_META[m].valence - score) < Math.abs(MOOD_META[best].valence - score) ? m : best), 'neutral');
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface Forecast {
  score: number;
  mood: Mood;
  /** how much there is to go on: 0..1 */
  confidence: number;
}

/**
 * Tomorrow's likely mood: the recent trend (an exponentially weighted average of the last two
 * weeks) nudged by how that weekday usually goes. Needs at least three days of moods.
 */
export function forecast(s: AppState): Forecast | null {
  const days = lastDays(s, 56).filter((d) => d.score !== null);
  const recent = lastDays(s, 14).filter((d) => d.score !== null);
  if (recent.length < 3) return null;
  let level = recent[0].score!;
  for (const d of recent.slice(1)) level = level * 0.65 + d.score! * 0.35;
  const overall = days.reduce((a, d) => a + d.score!, 0) / days.length;
  const tomorrow = (new Date().getDay() + 1) % 7;
  const same = days.filter((d) => d.date.getDay() === tomorrow);
  const offset = same.length ? (same.reduce((a, d) => a + d.score!, 0) / same.length - overall) * (same.length / (same.length + 3)) : 0;
  const score = Math.max(-1, Math.min(1, level + offset));
  return { score, mood: moodFor(score), confidence: Math.min(1, days.length / 21) };
}

export interface Insight {
  icon: string;
  text: string;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Patterns worth pointing out, strongest first. Each only appears once there's enough data. */
export function patterns(s: AppState): Insight[] {
  const out: (Insight & { strength: number })[] = [];
  const days = lastDays(s, 90).filter((d) => d.score !== null);
  if (days.length < 4) return [];

  // trend: this week against last week
  const wk = lastDays(s, 14);
  const a = wk.slice(0, 7).filter((d) => d.score !== null).map((d) => d.score!);
  const b = wk.slice(7).filter((d) => d.score !== null).map((d) => d.score!);
  if (a.length >= 2 && b.length >= 2) {
    const diff = avg(b) - avg(a);
    if (Math.abs(diff) > 0.15) out.push({ icon: diff > 0 ? '📈' : '📉', text: diff > 0 ? 'This week has felt brighter than last week.' : 'This week has felt heavier than last week. Be gentle with yourself.', strength: Math.abs(diff) + 0.3 });
  }

  // weekdays
  const byWd = WEEKDAYS.map((_, i) => days.filter((d) => d.date.getDay() === i).map((d) => d.score!));
  const wdAvg = byWd.map((xs) => (xs.length >= 2 ? avg(xs) : null));
  const known = wdAvg.map((v, i) => ({ v, i })).filter((x) => x.v !== null) as { v: number; i: number }[];
  if (known.length >= 3) {
    const best = known.reduce((p, c) => (c.v > p.v ? c : p));
    const worst = known.reduce((p, c) => (c.v < p.v ? c : p));
    if (best.v - worst.v > 0.3) {
      out.push({ icon: '🗓️', text: `${WEEKDAYS[best.i]}s tend to be your best days; ${WEEKDAYS[worst.i]}s are often harder.`, strength: best.v - worst.v });
    }
  }

  // time of day
  const parts: [string, (h: number) => boolean][] = [
    ['mornings', (h) => h >= 5 && h < 12],
    ['afternoons', (h) => h >= 12 && h < 17],
    ['evenings', (h) => h >= 17 && h < 22],
    ['late nights', (h) => h >= 22 || h < 5],
  ];
  const tod = parts
    .map(([name, f]) => {
      const xs = s.moods.filter((m) => f(new Date(m.at).getHours())).map((m) => MOOD_META[m.mood].valence);
      return { name, v: xs.length >= 3 ? avg(xs) : null };
    })
    .filter((x) => x.v !== null) as { name: string; v: number }[];
  if (tod.length >= 2) {
    const hi = tod.reduce((p, c) => (c.v > p.v ? c : p));
    const lo = tod.reduce((p, c) => (c.v < p.v ? c : p));
    if (hi.v - lo.v > 0.3) out.push({ icon: '🕰️', text: `You usually feel better in the ${hi.name} than in the ${lo.name}.`, strength: hi.v - lo.v });
  }

  // habits: days with the habit against days without
  for (const h of s.habits) {
    const done = days.filter((d) => h.log.includes(d.key)).map((d) => d.score!);
    const not = days.filter((d) => !h.log.includes(d.key)).map((d) => d.score!);
    if (done.length >= 3 && not.length >= 3) {
      const diff = avg(done) - avg(not);
      if (diff > 0.25) out.push({ icon: h.emoji, text: `On days you ${h.name.toLowerCase()}, your mood is noticeably better.`, strength: diff });
    }
  }

  // people
  for (const p of s.people.filter((p) => p.mentions >= 3)) {
    if (p.sentiment > 0.45) out.push({ icon: '💛', text: `Talking about ${p.name} usually comes with good feelings.`, strength: p.sentiment * 0.6 });
    else if (p.sentiment < -0.4) out.push({ icon: '🫂', text: `${p.name} comes up when things feel hard. Want to talk about it sometime?`, strength: -p.sentiment * 0.6 });
  }

  // swings: big day-to-day changes in the last month
  const month = lastDays(s, 30);
  let swings = 0;
  let biggest: { from: Day; to: Day; d: number } | null = null;
  for (let i = 1; i < month.length; i++) {
    const p = month[i - 1];
    const c = month[i];
    if (p.score === null || c.score === null) continue;
    const d = Math.abs(c.score - p.score);
    if (d >= 0.8) swings++;
    if (!biggest || d > biggest.d) biggest = { from: p, to: c, d };
  }
  if (swings >= 2) out.push({ icon: '🎢', text: `${swings} big mood swings this month, the biggest on ${biggest!.to.date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}.`, strength: 0.4 + swings * 0.05 });
  else if (days.length >= 10) {
    const sd = Math.sqrt(avg(days.map((d) => (d.score! - avg(days.map((x) => x.score!))) ** 2)));
    if (sd < 0.25) out.push({ icon: '🌿', text: 'Your moods have been steady lately.', strength: 0.3 });
  }

  // good-day streak
  let streak = 0;
  for (const d of [...lastDays(s, 30)].reverse()) {
    if (d.score === null) continue;
    if (d.score > 0.2) streak++;
    else break;
  }
  if (streak >= 3) out.push({ icon: '✨', text: `${streak} good days in a row. Lovely.`, strength: 0.5 + streak * 0.03 });

  return out.sort((x, y) => y.strength - x.strength).map(({ icon, text }) => ({ icon, text }));
}

/** Share of each mood over the last `n` days (counts, most common first). */
export function mix(s: AppState, n = 30): { mood: Mood; count: number }[] {
  const since = Date.now() - n * 86400e3;
  const c = new Map<Mood, number>();
  for (const m of s.moods) if (m.at >= since) c.set(m.mood, (c.get(m.mood) ?? 0) + 1);
  return [...c.entries()].map(([mood, count]) => ({ mood, count })).sort((a, b) => b.count - a.count);
}

/** Average score per weekday (Sunday first) over the last 12 weeks; null where there's too little. */
export function weekdayAverages(s: AppState): (number | null)[] {
  const days = lastDays(s, 84).filter((d) => d.score !== null);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const xs = days.filter((d) => d.date.getDay() === i).map((d) => d.score!);
    return xs.length ? avg(xs) : null;
  });
}
