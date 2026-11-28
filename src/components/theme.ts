const light = {
  bg: '#FAF8F5',
  card: '#FFFFFF',
  cardAlt: '#F2EFEB',
  text: '#1E1C21',
  sub: '#8C8791',
  faint: '#C4BFC6',
  border: '#ECE8E3',
  /** ink: primary buttons, selection. Colour comes from the character, not the chrome. */
  accent: '#1E1C21',
  accentSoft: '#EFECE8',
  /** the one warm highlight: unread dots, the live mic */
  pop: '#FF6F86',
  good: '#4FA36C',
  warn: '#E2A03F',
  danger: '#D64545',
  bubbleUser: '#1E1C21',
  bubbleUserText: '#FFFFFF',
  bubbleBot: '#F2EFEB',
};

const dark: typeof light = {
  bg: '#1B1820',
  card: '#26222D',
  cardAlt: '#2F2A37',
  text: '#F4EEF6',
  sub: '#A79FB0',
  faint: '#5A5462',
  border: '#3A3443',
  accent: '#F4EEF6',
  accentSoft: '#3A3443',
  pop: '#FF6F86',
  good: '#6CC48A',
  warn: '#F0B24E',
  danger: '#F06A66',
  bubbleUser: '#C95D7F',
  bubbleUserText: '#FFFFFF',
  bubbleBot: '#2F2A37',
};

export type Theme = typeof light;

/** The app always uses the light theme. (`dark` is kept in case a dark mode is wanted later.) */
export function useTheme(): Theme {
  return light;
}

export { dark as darkTheme };

/** Generous sizes: many users are older and read on small screens. */
export const type = {
  title: { fontSize: 30, fontWeight: '700' as const, letterSpacing: -0.6 },
  h2: { fontSize: 18, fontWeight: '600' as const, letterSpacing: -0.2 },
  body: { fontSize: 17, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 19 },
  /** small caps-style section labels */
  label: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const },
};
