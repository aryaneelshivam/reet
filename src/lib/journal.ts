import { moodValence, type Extraction } from './extract';
import { capped, dayKey, getState, setState, uid } from './store';
import type { AppState, Experience, FollowUp, Habit, MemoryKind, Mood, MoodEntry, Note, Person } from './types';
import { learned, noticedNothing, type Learned } from './learned';

const HABIT_EMOJI: Record<string, string> = {
  Walk: '🚶', Exercise: '💪', Meditate: '🧘', Read: '📖', Water: '💧', 'Sleep early': '🌙',
  'Call someone': '📞', Cook: '🍳', Medication: '💊',
};

export function logMood(mood: Mood, intensity: number, source: MoodEntry['source'], note?: string) {
  setState((s) => ({ moods: capped([...s.moods, { id: uid(), at: Date.now(), mood, intensity, source, note }], 2000) }));
}

export function logHabit(name: string, observed = false) {
  const today = dayKey();
  setState((s) => {
    const existing = s.habits.find((h) => h.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (existing.log.includes(today)) return {};
      return { habits: s.habits.map((h) => (h === existing ? { ...h, log: capped([...h.log, today], 400) } : h)) };
    }
    const habit: Habit = { id: uid(), name, emoji: HABIT_EMOJI[name] ?? '✨', log: [today], observed };
    return { habits: [...s.habits, habit] };
  });
}

export function streak(h: Habit): number {
  let n = 0;
  const d = new Date();
  if (!h.log.includes(dayKey(d))) d.setDate(d.getDate() - 1); // today not logged yet doesn't break the streak
  while (h.log.includes(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Returns false when it was already remembered. */
export function addMemory(text: string, kind: MemoryKind, source: 'auto' | 'user', personIds?: string[]): boolean {
  const norm = text.trim().toLowerCase();
  let added = false;
  setState((s) => {
    if (s.memories.some((m) => m.text.trim().toLowerCase() === norm)) return {};
    added = true;
    return {
      memories: capped(
        [...s.memories, { id: uid(), text: text.trim(), kind, createdAt: Date.now(), pinned: source === 'user', source, personIds }],
        1000,
      ),
    };
  });
  return added;
}

export function forgetMemory(id: string) {
  setState((s) => ({ memories: s.memories.filter((m) => m.id !== id) }));
}

export function togglePin(id: string) {
  setState((s) => ({ memories: s.memories.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m)) }));
}

export function upsertPerson(p: { name: string; relation?: string; fact?: string; sentiment?: number; phone?: string }): Person {
  let result!: Person;
  setState((s) => {
    const existing = s.people.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    if (existing) {
      const mentions = existing.mentions + 1;
      result = {
        ...existing,
        relation: existing.relation ?? p.relation,
        phone: existing.phone ?? p.phone,
        notes: p.fact && !existing.notes.includes(p.fact) ? capped([...existing.notes, p.fact], 30) : existing.notes,
        sentiment: p.sentiment === undefined ? existing.sentiment : (existing.sentiment * existing.mentions + p.sentiment) / mentions,
        mentions,
        lastMentioned: Date.now(),
      };
      return { people: s.people.map((x) => (x === existing ? result : x)) };
    }
    result = {
      id: uid(),
      name: p.name,
      relation: p.relation,
      phone: p.phone,
      notes: p.fact ? [p.fact] : [],
      sentiment: p.sentiment ?? 0,
      mentions: 1,
      lastMentioned: Date.now(),
    };
    return { people: [...s.people, result] };
  });
  return result;
}

/** Returns false when it was already saved. */
export function addDate(title: string, date: string, kind: 'birthday' | 'anniversary' | 'milestone' | 'event', personId?: string): boolean {
  let added = false;
  setState((s) => {
    if (s.dates.some((d) => d.title.toLowerCase() === title.toLowerCase())) return {};
    added = true;
    return { dates: [...s.dates, { id: uid(), title, date, kind, recurring: kind !== 'event', personId }] };
  });
  return added;
}

export function addExperience(kind: Experience['kind'], title: string, emoji: string) {
  setState((s) => ({ experiences: capped([...s.experiences, { id: uid(), kind, title, emoji, at: Date.now() }], 500) }));
}

/** Follow-ups still open, oldest first (the extractor numbers them 1..n in this order). */
export function openFollowUps(s: AppState): FollowUp[] {
  const today = dayKey();
  // a week after it happened, it's old news
  const stale = (f: FollowUp) => (f.date ? daysBetween(f.date, today) > 7 : Date.now() - f.createdAt > 14 * 86400e3);
  return s.followUps.filter((f) => !f.done && !stale(f)).slice(-10);
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
}

/** Returns false when it's already waiting to be asked about. */
export function addFollowUp(text: string, date?: string): boolean {
  const norm = text.trim().toLowerCase();
  if (!norm) return false;
  let added = false;
  setState((s) => {
    if (s.followUps.some((f) => !f.done && f.text.trim().toLowerCase() === norm)) return {};
    added = true;
    return { followUps: capped([...s.followUps, { id: uid(), text: text.trim(), date: /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? date : undefined, createdAt: Date.now(), done: false }], 200) };
  });
  return added;
}

export function markFollowUps(ids: string[], patch: Partial<FollowUp>) {
  if (!ids.length) return;
  setState((s) => ({ followUps: s.followUps.map((f) => (ids.includes(f.id) ? { ...f, ...patch } : f)) }));
}

/**
 * Applies what the ambient logger noticed. `open` is the follow-up list the extractor was shown
 * (its `resolved` numbers point into it). Returns short human-readable notes of what changed.
 */
export function applyExtraction(ex: Extraction, source: MoodEntry['source'], open: FollowUp[] = []): string[] {
  const s = getState();
  if (!s.settings.ambientLogging) return [];
  const noticed: string[] = [];
  if (ex.mood) {
    logMood(ex.mood.mood, ex.mood.intensity, source);
    noticed.push(`mood: ${ex.mood.mood}`);
  }
  // what's actually new, for the memory toast (a person or fact it already knew doesn't count)
  const saved: Learned[] = [];
  const personIds: string[] = [];
  for (const p of ex.people) {
    const sentiment = p.sentiment ?? (ex.mood ? moodValence(ex.mood.mood) : undefined);
    const before = getState().people.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    const person = upsertPerson({ ...p, sentiment });
    personIds.push(person.id);
    if (!before) {
      noticed.push(`met ${person.name}`);
      saved.push({ kind: 'person', detail: person.name });
    } else if (person.notes.length > before.notes.length) saved.push({ kind: 'fact', detail: person.name });
  }
  for (const d of ex.dates) {
    const person = d.person ? getState().people.find((p) => p.name.toLowerCase() === d.person!.toLowerCase()) : undefined;
    if (addDate(d.title, d.date, d.kind, person?.id)) saved.push({ kind: 'date', detail: d.title });
    noticed.push(`saved ${d.title}`);
  }
  for (const m of ex.memories) if (addMemory(m.text, m.kind, 'auto', personIds.length ? personIds : undefined)) saved.push({ kind: 'memory', detail: m.text });
  for (const h of ex.habits) {
    logHabit(h, true);
    noticed.push(`habit: ${h}`);
  }
  markFollowUps(
    (ex.resolved ?? []).map((n) => open[n - 1]?.id).filter((id): id is string => !!id),
    { done: true },
  );
  for (const f of ex.followUps ?? []) if (addFollowUp(f.text, f.date)) saved.push({ kind: 'followUp', detail: f.text });
  if (saved.length) learned(saved);
  else noticedNothing();
  return noticed;
}

// ---------------------------------------------------------------- notes

/** Saves a dictated or written note; journals what it noticed (people, moods, dates) as usual. Returns its id. */
export function addNote(text: string, o: { kind?: Note['kind']; title?: string; mood?: Mood } = {}): string {
  const id = uid();
  const now = Date.now();
  setState((s) => ({ notes: capped([...s.notes, { id, text: text.trim(), kind: o.kind ?? 'note', title: o.title, mood: o.mood, createdAt: now, updatedAt: now }], 1000) }));
  return id;
}

export function updateNote(id: string, patch: Partial<Pick<Note, 'text' | 'title' | 'mood'>>) {
  setState((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)) }));
}

export function deleteNote(id: string) {
  setState((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
}
