/**
 * "The companion just learned something": what the memory toast shows. The journal reports what
 * it actually saved (a new memory, a person, a date, a follow-up, a reminder); things saved
 * together are merged into one toast. `noticing()` shows the soft "Remembering…" step while a
 * message that sounds memorable is still being worked out.
 */
export type LearnedKind = 'memory' | 'person' | 'fact' | 'date' | 'followUp' | 'reminder' | 'task';
export interface Learned {
  kind: LearnedKind;
  /** e.g. the person's name, the reminder text */
  detail?: string;
}

export type MemoryToastState = { phase: 'noticing'; key: number } | { phase: 'saved'; key: number; title: string; detail?: string; emoji: string } | null;

let state: MemoryToastState = null;
const listeners = new Set<() => void>();
const set = (s: MemoryToastState) => {
  state = s;
  listeners.forEach((l) => l());
};
export const getMemoryToast = () => state;
export function subscribeMemoryToast(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

let batch: Learned[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

/** A message sounds like something worth remembering; the saving step follows (or it fades). */
export function noticing() {
  if (state?.phase === 'saved') return;
  set({ phase: 'noticing', key: Date.now() });
  clearTimeout(noticeTimer);
  // nothing was saved after all (or the reply failed): let it go quietly
  noticeTimer = setTimeout(() => state?.phase === 'noticing' && set(null), 12000);
}

/** Something was saved. Calls within a moment of each other become one toast. */
export function learned(items: Learned | Learned[]) {
  const list = Array.isArray(items) ? items : [items];
  if (!list.length) return;
  batch.push(...list);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 350);
}

/** Called when the noticing step finds nothing to save. */
export function noticedNothing() {
  if (state?.phase === 'noticing' && !batch.length) set(null);
}

/** The toast has finished showing. */
export function clearMemoryToast() {
  set(null);
}

const short = (s: string, n = 34) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function flush() {
  const items = batch;
  batch = [];
  clearTimeout(noticeTimer);
  if (!items.length) return;
  const of = (k: LearnedKind) => items.filter((i) => i.kind === k);
  const reminders = [...of('reminder'), ...of('task')];
  const people = of('person');
  const facts = of('fact');
  const memories = of('memory');
  const dates = of('date');
  const follow = of('followUp');
  const learnedCount = people.length + facts.length + memories.length + dates.length + follow.length;

  let title: string;
  let detail: string | undefined;
  let emoji = '✨';
  if (reminders.length && !learnedCount) {
    const r = reminders[0];
    title = r.kind === 'reminder' ? 'A new reminder added' : 'Added to your list';
    detail = reminders.length > 1 ? `${reminders.length} new items` : r.detail && short(r.detail);
    emoji = '⏰';
  } else if (learnedCount > 1 || (reminders.length && learnedCount)) {
    title = 'I got to learn something new';
    const who = people[0]?.detail ?? facts[0]?.detail;
    detail = who ? `about ${who}, and more` : `${learnedCount + reminders.length} things saved`;
    emoji = '🧠';
  } else if (people.length) {
    title = 'Met someone new';
    detail = people[0].detail;
    emoji = '🤝';
  } else if (facts.length) {
    title = 'I got to learn something new';
    detail = facts[0].detail && `about ${facts[0].detail}`;
    emoji = '💡';
  } else if (dates.length) {
    title = 'Saved an important date';
    detail = dates[0].detail && short(dates[0].detail);
    emoji = '📅';
  } else if (follow.length) {
    title = 'I’ll ask how it goes';
    detail = follow[0].detail && short(follow[0].detail);
    emoji = '💭';
  } else {
    title = 'A new memory added';
    detail = memories[0]?.detail && short(memories[0].detail);
  }
  set({ phase: 'saved', key: Date.now(), title, detail, emoji });
}
