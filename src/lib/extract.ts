import type { MemoryKind, Mood, Person } from './types';

/** What the ambient logger pulls out of a single thing the user said. Same shape the cloud /extract returns. */
export interface Extraction {
  mood?: { mood: Mood; intensity: number };
  people: { name: string; relation?: string; fact?: string; sentiment?: number }[];
  dates: { title: string; date: string; kind: 'birthday' | 'anniversary' | 'milestone' | 'event'; person?: string }[];
  memories: { text: string; kind: MemoryKind }[];
  habits: string[];
  /** things to ask about later (cloud extraction only) */
  followUps?: { text: string; date?: string }[];
  /** numbers (1-based) of open follow-ups the user has now told us about */
  resolved?: number[];
}

export const MOOD_WORDS: [Mood, RegExp][] = [
  ['joyful', /\b(amazing|fantastic|wonderful|great day|so happy|thrilled|excited|delighted|over the moon|best day)\b/i],
  ['content', /\b(happy|good|nice|pleasant|grateful|thankful|proud|fine day|lovely)\b/i],
  ['calm', /\b(calm|relaxed|peaceful|at ease|chill|rested)\b/i],
  ['tired', /\b(tired|exhausted|drained|sleepy|worn out|knackered|no energy|fatigued)\b/i],
  ['anxious', /\b(anxious|worried|nervous|stressed|panic|overwhelmed|scared|afraid|on edge|uneasy)\b/i],
  ['lonely', /\b(lonely|alone|isolated|no one|nobody|miss (him|her|them|my)|left out)\b/i],
  ['sad', /\b(sad|down|depressed|upset|crying|cried|heartbroken|miserable|low|blue|grief|grieving|hopeless)\b/i],
  ['angry', /\b(angry|mad|furious|annoyed|frustrated|irritated|fed up|pissed)\b/i],
];

const RELATIONS =
  'mom|mum|mother|dad|father|sister|brother|wife|husband|partner|boyfriend|girlfriend|son|daughter|grandson|granddaughter|grandma|grandpa|grandmother|grandfather|nan|aunt|uncle|cousin|friend|best friend|boss|colleague|coworker|neighbour|neighbor|doctor|nurse|therapist|carer|caregiver|niece|nephew';

const FAMILY_TITLE: Record<string, string> = {
  mom: 'Mom', mum: 'Mum', mother: 'Mother', dad: 'Dad', father: 'Father', grandma: 'Grandma',
  grandpa: 'Grandpa', grandmother: 'Grandmother', grandfather: 'Grandfather', nan: 'Nan',
};

const HABIT_PATTERNS: [string, RegExp][] = [
  ['Walk', /\b(went for a walk|walked|took a walk|going for a walk)\b/i],
  ['Exercise', /\b(worked out|exercised|went to the gym|went running|ran \d|did yoga|swam|went swimming)\b/i],
  ['Meditate', /\b(meditated|did some breathing|mindfulness)\b/i],
  ['Read', /\b(read a book|was reading|finished (a|my) book|read for)\b/i],
  ['Water', /\b(drank (more )?water|stayed hydrated)\b/i],
  ['Sleep early', /\b(slept early|went to bed early|good night'?s sleep|slept well)\b/i],
  ['Call someone', /\b(called|phoned|video called|facetimed) (my|a) \w+/i],
  ['Cook', /\b(cooked|made (dinner|lunch|breakfast)|baked)\b/i],
  ['Medication', /\b(took my (meds|medication|pills|tablets))\b/i],
];

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function parseDayMonth(s: string): string | undefined {
  const t = s.toLowerCase();
  const m1 = t.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS.join('|')})`));
  const m2 = t.match(new RegExp(`(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?`));
  let day: number | undefined;
  let month: number | undefined;
  if (m1) {
    day = parseInt(m1[1], 10);
    month = MONTHS.indexOf(m1[2]) + 1;
  } else if (m2) {
    month = MONTHS.indexOf(m2[1]) + 1;
    day = parseInt(m2[2], 10);
  }
  if (!day || !month) return undefined;
  const year = new Date().getFullYear();
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function extractHeuristic(text: string, known: Person[]): Extraction {
  const out: Extraction = { people: [], dates: [], memories: [], habits: [] };
  const intens = /\b(really|so|very|extremely|incredibly|super|terribly|awfully)\b/i.test(text) ? 4 : 3;

  for (const [mood, re] of MOOD_WORDS) {
    const hit = re.exec(text);
    if (hit) {
      // Negation just before the word ("not good", "don't feel calm") flips positive moods to low.
      const before = text.slice(Math.max(0, hit.index - 20), hit.index).toLowerCase();
      const negated = /\b(not|never|no)\b|n't\b/.test(before);
      if (negated && ['joyful', 'content', 'calm'].includes(mood)) out.mood = { mood: 'sad', intensity: 2 };
      else if (negated) continue; // "not tired" says little; keep looking
      else out.mood = { mood, intensity: intens };
      break;
    }
  }

  // "my friend Priya", "my sister", "My grandson Tom"
  const relRe = new RegExp(`\\b[Mm]y (${RELATIONS})(?:,)?(?: ([A-Z][a-z]+))?`, 'g');
  let m: RegExpExecArray | null;
  while ((m = relRe.exec(text))) {
    const relation = m[1].toLowerCase();
    const name = m[2] ?? FAMILY_TITLE[relation] ?? undefined;
    if (name) out.people.push({ name, relation, sentiment: out.mood ? moodValence(out.mood.mood) : undefined });
  }
  // Known people mentioned by name
  for (const p of known) {
    if (new RegExp(`\\b${escapeRe(p.name)}\\b`, 'i').test(text) && !out.people.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) {
      out.people.push({ name: p.name, sentiment: out.mood ? moodValence(out.mood.mood) : undefined });
    }
  }
  // Attach a fact to a person when the sentence is about them.
  for (const person of out.people) {
    const sentence = text.split(/(?<=[.!?])\s+/).find((s) => s.toLowerCase().includes(person.name.toLowerCase()) || (person.relation && s.toLowerCase().includes(person.relation)));
    if (sentence && sentence.length > 12 && sentence.length < 160) person.fact = sentence.trim();
  }

  // Birthdays & anniversaries: "Priya's birthday is on 3 March", "our anniversary is June 12"
  const bday = text.match(/\b([A-Z][a-z]+|my \w+)'?s birthday (?:is )?(?:on )?([^.,!?]+)/i);
  if (bday) {
    const date = parseDayMonth(bday[2]);
    if (date) {
      const who = bday[1].toLowerCase().startsWith('my ') ? FAMILY_TITLE[bday[1].slice(3).toLowerCase()] ?? cap(bday[1].slice(3)) : bday[1];
      out.dates.push({ title: `${who}'s birthday`, date, kind: 'birthday', person: who });
    }
  }
  const myBday = text.match(/\bmy birthday (?:is )?(?:on )?([^.,!?]+)/i);
  if (myBday && !bday) {
    const date = parseDayMonth(myBday[1]);
    if (date) out.dates.push({ title: 'Your birthday', date, kind: 'birthday' });
  }
  const anniv = text.match(/\banniversary (?:is )?(?:on )?([^.,!?]+)/i);
  if (anniv) {
    const date = parseDayMonth(anniv[1]);
    if (date) out.dates.push({ title: 'Anniversary', date, kind: 'anniversary' });
  }

  // Preferences, goals, upcoming events.
  const pref = text.match(/\bI (?:really )?(love|like|enjoy|hate|can't stand|prefer|adore) ([^.,!?]{3,60})/i);
  if (pref) out.memories.push({ text: `${cap(pref[1].toLowerCase())}s ${pref[2].trim()}`, kind: 'preference' });
  const goal = text.match(/\b(?:I want to|I'd like to|my goal is to|I'm trying to|I hope to) ([^.,!?]{3,80})/i);
  if (goal) out.memories.push({ text: `Wants to ${goal[1].trim()}`, kind: 'goal' });
  const event = text.match(/\bI(?:'ve| have) (?:got )?(?:a|an|my) ([^.,!?]{3,60}?) (tomorrow|today|tonight|on \w+|next \w+|this \w+)/i);
  if (event) out.memories.push({ text: `Has ${event[1].trim()} ${event[2]}`, kind: 'event' });

  for (const [habit, re] of HABIT_PATTERNS) if (re.test(text)) out.habits.push(habit);

  return out;
}

export function moodValence(m: Mood): number {
  return { joyful: 1, content: 0.6, calm: 0.4, neutral: 0, tired: -0.2, anxious: -0.5, lonely: -0.6, sad: -0.8, angry: -0.7 }[m];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
