import { memo } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import { highlight, type Mark } from '../lib/highlight';
import { MOOD_META } from '../lib/persona';
import { useStore } from '../lib/store';
import type { Mood } from '../lib/types';

/** Soft marker-pen colours: a tinted background with a deeper text colour. */
export const MARK_STYLE: Record<Exclude<Mark, 'feeling'>, { bg: string; fg: string; label: string }> = {
  person: { bg: '#EFE7FF', fg: '#5B3DB8', label: 'People' },
  time: { bg: '#E3F0FB', fg: '#1D5F99', label: 'Times' },
  amount: { bg: '#E3F4E8', fg: '#2B7146', label: 'Amounts' },
  important: { bg: '#FFE4EA', fg: '#B3164A', label: 'Important' },
};

const feelingStyle = (mood?: Mood): TextStyle => ({ backgroundColor: `${mood ? MOOD_META[mood].color : '#CFCFCF'}55`, color: '#2B2730' });

/**
 * A note's text with its important words marked: people, times, amounts, feelings (in the
 * mood's colour) and anything flagged as important. `trailing` is shown faintly after it (the
 * words still being spoken while dictating).
 */
export const Highlighted = memo(function Highlighted({ text, trailing, style, numberOfLines }: { text: string; trailing?: string; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const people = useStore((s) => s.people);
  const pieces = highlight(text, people);
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {pieces.map((p, i) =>
        p.mark ? (
          <Text key={i} style={[{ fontWeight: '600' }, p.mark === 'feeling' ? feelingStyle(p.mood) : { backgroundColor: MARK_STYLE[p.mark].bg, color: MARK_STYLE[p.mark].fg }]}>
            {p.text}
          </Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        ),
      )}
      {trailing ? <Text style={{ opacity: 0.45 }}>{`${text ? ' ' : ''}${trailing}`}</Text> : null}
    </Text>
  );
});

/** A small key to the colours. */
export function MarkLegend() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {Object.values(MARK_STYLE).map((m) => (
        <Text key={m.label} style={{ fontSize: 12, fontWeight: '600', color: m.fg, backgroundColor: m.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' }}>
          {m.label}
        </Text>
      ))}
      <Text style={{ fontSize: 12, fontWeight: '600', color: '#2B2730', backgroundColor: `${MOOD_META.joyful.color}66`, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' }}>Feelings</Text>
    </View>
  );
}
