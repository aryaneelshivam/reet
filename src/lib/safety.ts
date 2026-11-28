/**
 * Crisis detection. This is deliberately conservative: when it fires, the app shows
 * a "reach out now" card with real helplines in addition to the companion's reply.
 * The companion is a friend, not a therapist, and must never be the only line of support.
 */
const CRISIS_PATTERNS = [
  /\b(kill|hurt|harm) (myself|me)\b/i,
  /\bsuicid/i,
  /\bend (it all|my life)\b/i,
  /\b(don'?t|do not) want to (live|be alive|be here)\b/i,
  /\bno reason to live\b/i,
  /\bbetter off (dead|without me)\b/i,
  /\bself[- ]harm/i,
];

export function detectCrisis(text: string): boolean {
  return CRISIS_PATTERNS.some((p) => p.test(text));
}

export const HELPLINES = [
  { region: 'US & Canada', label: 'Call or text 988', url: 'tel:988' },
  { region: 'UK & Ireland', label: 'Samaritans 116 123', url: 'tel:116123' },
  { region: 'India', label: 'Tele-MANAS 14416', url: 'tel:14416' },
  { region: 'Anywhere', label: 'Find a helpline', url: 'https://findahelpline.com' },
  { region: 'Emergency', label: 'Local emergency number', url: 'tel:112' },
];
