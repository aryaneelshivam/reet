/**
 * Small natural-language time parser for voice commands like
 * "in 10 minutes", "at 5pm", "tomorrow at 9", "tonight", "on friday at 3:30".
 * Returns undefined when no time expression is found.
 */
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseWhen(text: string, now = new Date()): Date | undefined {
  const t = text.toLowerCase();
  let base: Date | undefined;

  const rel = t.match(/in (\d+|an?|half an) (minute|min|hour|hr|day|week)s?/);
  if (rel) {
    const n = rel[1] === 'a' || rel[1] === 'an' ? 1 : rel[1] === 'half an' ? 0.5 : parseInt(rel[1], 10);
    const unit = rel[2];
    const ms =
      unit.startsWith('min') ? 60e3 : unit.startsWith('h') ? 3600e3 : unit === 'day' ? 86400e3 : 7 * 86400e3;
    return new Date(now.getTime() + n * ms);
  }

  if (/\btomorrow\b/.test(t)) {
    base = new Date(now);
    base.setDate(base.getDate() + 1);
  } else if (/\b(today|tonight|this evening|this afternoon|this morning)\b/.test(t)) {
    base = new Date(now);
  } else {
    const wd = WEEKDAYS.findIndex((d) => new RegExp(`\\b(on |next )?${d}\\b`).test(t));
    if (wd >= 0) {
      base = new Date(now);
      const diff = (wd - now.getDay() + 7) % 7 || 7;
      base.setDate(base.getDate() + diff);
    }
  }

  const clock = t.match(/\bat (\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
  let hour: number | undefined;
  let minute = 0;
  if (clock) {
    hour = parseInt(clock[1], 10);
    minute = clock[2] ? parseInt(clock[2], 10) : 0;
    const ap = clock[3]?.replace(/\./g, '');
    if (ap === 'pm' && hour < 12) hour += 12;
    if (ap === 'am' && hour === 12) hour = 0;
    // "at 5" with no am/pm: assume the next upcoming occurrence during waking hours
    if (!ap && hour < 8) hour += 12;
  } else if (/\bnoon\b/.test(t)) hour = 12;
  else if (/\btonight|this evening|evening\b/.test(t)) hour = 19;
  else if (/\bafternoon\b/.test(t)) hour = 15;
  else if (/\bmorning\b/.test(t)) hour = 9;

  if (hour === undefined && !base) return undefined;
  const d = base ?? new Date(now);
  d.setHours(hour ?? 9, minute, 0, 0);
  if (!base && d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

/** Strips time phrases so "remind me to call mum tomorrow at 5" -> "call mum". */
export function stripWhen(text: string): string {
  return text
    .replace(/\b(in (\d+|an?|half an) (minute|min|hour|hr|day|week)s?)\b/gi, '')
    .replace(/\b(tomorrow|today|tonight|this (morning|afternoon|evening)|(on |next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday))\b/gi, '')
    .replace(/\bat \d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatWhen(d: Date): string {
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const tmrw = new Date(now);
  tmrw.setDate(now.getDate() + 1);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `today at ${time}`;
  if (d.toDateString() === tmrw.toDateString()) return `tomorrow at ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })} at ${time}`;
}
