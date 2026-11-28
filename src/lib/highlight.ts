import { MOOD_WORDS } from './extract';
import type { Mood, Person } from './types';

/**
 * Finds the words worth highlighting in a note, on the phone: the people in their life, times
 * and dates, feelings, amounts, and things they flagged as important ("remember", "must",
 * "deadline"). Returns the text cut into plain and highlighted pieces, in order.
 */
export type Mark = 'person' | 'time' | 'feeling' | 'important' | 'amount';
export interface Piece {
  text: string;
  mark?: Mark;
  /** for feelings: which mood, so it can be coloured */
  mood?: Mood;
}

const RELATIONS = 'mum|mom|mother|dad|father|amma|appa|papa|mummy|nani|nana|dadi|dada|sister|brother|didi|bhaiya|wife|husband|son|daughter|grandma|grandpa|aunt|uncle|cousin|friend|boss|doctor|teacher|neighbour|neighbor';
const TIME =
  /\b(today|tonight|tomorrow|yesterday|this (morning|afternoon|evening|week|weekend|month)|next (week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|last (night|week|month|year)|(on )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?|\d{1,2}(:\d{2})?\s?(am|pm)|\d{1,2}(st|nd|rd|th)?\s(of\s)?(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)|(jan(uary)?|feb(ruary)?|march|april|june|july|august|september|october|november|december)\s\d{1,2}(st|nd|rd|th)?|(at )?(noon|midnight)|in the (morning|afternoon|evening))\b/gi;
const AMOUNT = /(₹|rs\.?\s?|\$|€|£)\s?\d[\d,]*(\.\d+)?|\b\d[\d,]*(\.\d+)?\s?(rupees|lakh|crore|kg|km|minutes|hours|days|weeks|percent|%)/gi;
const IMPORTANT = /\b(important|remember to|don'?t forget|must|have to|need to|deadline|urgent|by (tomorrow|tonight|monday|tuesday|wednesday|thursday|friday)|promise(d)?)\b/gi;

interface Hit {
  start: number;
  end: number;
  mark: Mark;
  mood?: Mood;
}

export function highlight(text: string, people: Person[] = []): Piece[] {
  const hits: Hit[] = [];
  const add = (re: RegExp, mark: Mark, mood?: Mood) => {
    for (const m of text.matchAll(re)) if (m[0].trim()) hits.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, mark, mood });
  };
  // people they've mentioned before, and family words ("my mum")
  const names = people.map((p) => p.name).filter((n) => n.length > 1).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (names.length) add(new RegExp(`\\b(${names.join('|')})\\b`, 'gi'), 'person');
  add(new RegExp(`\\bmy (${RELATIONS})\\b`, 'gi'), 'person');
  add(TIME, 'time');
  add(AMOUNT, 'amount');
  add(IMPORTANT, 'important');
  for (const [mood, re] of MOOD_WORDS) add(new RegExp(re.source, 'gi'), 'feeling', mood);

  // earliest first; on overlap the longer (then the earlier-listed) one wins
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: Hit[] = [];
  for (const h of hits) if (!kept.length || h.start >= kept[kept.length - 1].end) kept.push(h);

  const out: Piece[] = [];
  let at = 0;
  for (const h of kept) {
    if (h.start > at) out.push({ text: text.slice(at, h.start) });
    out.push({ text: text.slice(h.start, h.end), mark: h.mark, mood: h.mood });
    at = h.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** A short title from the first words: "Walked to the market with Mum…" */
export function titleFrom(text: string): string {
  const first = text.trim().split(/(?<=[.!?])\s+/)[0] ?? '';
  const words = first.replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
  if (!words.length) return 'Untitled';
  const t = words.slice(0, 7).join(' ');
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}${words.length > 7 ? '…' : ''}`;
}
