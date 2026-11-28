import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { addExperience, streak } from './journal';
import { daysUntil } from './persona';
import { bondLevel, capped, getState, setState, uid } from './store';
import type { AppState, Thought } from './types';

const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

const WHIMSY = [
  'I was watching the clouds out of your phone camera… just kidding. But I did wonder what the sky looks like where you are.',
  "Random thought: if I had a snack, I think it'd be a tiny cinnamon bun. What would yours be?",
  'I practised my wiggle today. 10/10, would wiggle again.',
  'Did you know otters hold hands when they sleep so they don’t drift apart? I thought you should know.',
  'I hope you drank some water today. Consider this a very small, very cute reminder.',
  'Today I learned the word "petrichor". It means the smell of rain on dry ground. Isn’t that lovely?',
];

/** Candidates for something the companion might bring up on its own, best first. */
export function thoughtCandidates(s: AppState): { text: string; reason: string }[] {
  const out: { text: string; reason: string }[] = [];
  const name = s.user.name || 'friend';

  for (const d of s.dates) {
    const days = daysUntil(d.date, d.recurring);
    if (days === 0) out.push({ text: `It's ${d.title} today! 🎉 Want me to help you send a message?`, reason: 'date-today' });
    else if (days > 0 && days <= 3) out.push({ text: `Heads up: ${d.title} is in ${days} day${days > 1 ? 's' : ''}. Need a reminder or gift idea?`, reason: 'date-soon' });
  }

  const recent = s.moods.filter((m) => Date.now() - m.at < 3 * 86400e3);
  const low = recent.filter((m) => ['sad', 'lonely', 'anxious', 'angry'].includes(m.mood));
  if (recent.length >= 3 && low.length / recent.length > 0.6)
    out.push({ text: `I've noticed the last few days have felt heavy, ${name}. I'm here. Want to talk, or do something gentle together?`, reason: 'mood-trend' });

  const lastMood = s.moods[s.moods.length - 1];
  if (lastMood && Date.now() - lastMood.at > 12 * 3600e3 && Date.now() - lastMood.at < 48 * 3600e3 && ['sad', 'anxious', 'lonely'].includes(lastMood.mood))
    out.push({ text: `I kept thinking about how you felt yesterday. How are you today?`, reason: 'mood-followup' });

  const event = [...s.memories].reverse().find((m) => m.kind === 'event' && Date.now() - m.createdAt > 20 * 3600e3 && Date.now() - m.createdAt < 5 * 86400e3);
  if (event) out.push({ text: `You mentioned: "${event.text}". How did it go?`, reason: 'event-followup' });

  const missed = s.people.filter((p) => p.sentiment > 0.2 && Date.now() - p.lastMentioned > 10 * 86400e3).sort((a, b) => b.mentions - a.mentions)[0];
  if (missed) out.push({ text: `We haven't talked about ${missed.name} in a while. Maybe a quick hello would make their day?`, reason: 'person' });

  for (const h of s.habits) {
    const n = streak(h);
    if ([3, 7, 14, 30, 50, 100].includes(n)) out.push({ text: `${h.emoji} ${n}-day ${h.name.toLowerCase()} streak! I'm genuinely proud of you.`, reason: `streak-${h.id}-${n}` });
  }

  const days = Math.floor((Date.now() - s.user.metAt) / 86400e3);
  if ([7, 30, 100, 365].includes(days)) out.push({ text: `Guess what? We've known each other ${days} days now. Thank you for letting me be part of your life. 💛`, reason: `anniv-${days}` });

  const remembered = s.memories.filter((m) => m.kind === 'preference');
  if (remembered.length) out.push({ text: `I was just thinking about how you said: "${pick(remembered).text.toLowerCase()}". Tell me more about that sometime?`, reason: 'memory' });

  out.push({ text: pick(WHIMSY), reason: 'whimsy' });
  return out;
}

/** Creates an unprompted thought if enough time has passed. Called when the app comes to the foreground. */
export function maybeThink(minGapHours = 3): Thought | null {
  const s = getState();
  if (!s.settings.proactive || !s.onboarded) return null;
  const last = s.thoughts[s.thoughts.length - 1];
  if (last && Date.now() - last.at < minGapHours * 3600e3) return null;
  const used = new Set(s.thoughts.slice(-30).map((t) => t.reason));
  const cand = thoughtCandidates(s).find((c) => c.reason === 'whimsy' || c.reason === 'memory' || !used.has(c.reason));
  if (!cand) return null;
  const thought: Thought = { id: uid(), text: cand.text, at: Date.now(), seen: false, reason: cand.reason };
  setState((x) => ({ thoughts: capped([...x.thoughts, thought], 200) }));
  if (cand.reason.startsWith('anniv')) addExperience('milestone', cand.text, '🎂');
  return thought;
}

export function markThoughtsSeen() {
  setState((s) => ({ thoughts: s.thoughts.map((t) => (t.seen ? t : { ...t, seen: true })) }));
}

const CHECKIN_LINES = [
  'How was your day? I saved you a spot on the sofa. 🛋️',
  "I'm curious how today went. Tell me?",
  "Evening check-in! What's one good thing from today?",
  'Hey, just me. How are you feeling right now?',
];

/**
 * Schedules the character-initiated nudges as local notifications: a daily check-in at the user's
 * chosen hour and a heads-up the day before each important date. Rebuilt whenever state changes materially.
 */
export async function scheduleNudges(): Promise<void> {
  if (Platform.OS === 'web') return;
  const s = getState();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!s.settings.proactive) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;

  // Keep tasks' own reminders.
  for (const t of s.tasks) {
    if (!t.done && t.due && t.due > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        content: { title: `${s.character.name} here 👋`, body: `Just a nudge: ${t.text}` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(t.due) },
      });
    }
  }

  await Notifications.scheduleNotificationAsync({
    content: { title: s.character.name, body: pick(CHECKIN_LINES), data: { kind: 'checkin' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: s.user.checkInHour, minute: 0 },
  });

  for (const d of s.dates) {
    const days = daysUntil(d.date, d.recurring);
    if (days >= 1 && days <= 60) {
      const when = new Date();
      when.setDate(when.getDate() + days - 1);
      when.setHours(10, 0, 0, 0);
      if (when.getTime() > Date.now())
        await Notifications.scheduleNotificationAsync({
          content: { title: s.character.name, body: `Tomorrow is ${d.title}! Want to plan something?`, data: { kind: 'date', id: d.id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
        });
    }
  }
}

export function bondSummary(s: AppState) {
  return bondLevel(s.bondXp);
}
