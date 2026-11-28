import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import type { Day, Forecast } from '../../lib/moodStats';
import { MOOD_META } from '../../lib/persona';
import type { Mood } from '../../lib/types';
import { useTheme } from '../theme';

/**
 * Mood charts. A day's mood is a polarity (low ↔ good), so it's drawn on a diverging scale:
 * blue for low, a neutral grey for "okay", orange for good, with equal steps on each side.
 * Colour never carries meaning alone: every chart can be tapped for the day's mood in words,
 * and the heatmap has a list view.
 */
const LOW = ['#b7d3f6', '#6da7ec', '#256abf'];
const GOOD = ['#fbd9c9', '#f39b70', '#eb6834'];
const MID = '#e6e4df';

export function scoreColor(score: number): string {
  const a = Math.abs(score);
  if (a < 0.12) return MID;
  const step = a < 0.35 ? 0 : a < 0.65 ? 1 : 2;
  return score > 0 ? GOOD[step] : LOW[step];
}
export const scoreWord = (score: number) => (score > 0.5 ? 'Very good' : score > 0.12 ? 'Good' : score > -0.12 ? 'Okay' : score > -0.5 ? 'Low' : 'Very low');
export const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(2)}`;

/** The diverging key: Low … Okay … Good. */
export function ScaleKey() {
  const t = useTheme();
  const steps = [...LOW].reverse().concat(MID, GOOD);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ fontSize: 12, color: t.sub }}>Low</Text>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {steps.map((c) => (
          <View key={c} style={{ width: 16, height: 10, borderRadius: 3, backgroundColor: c }} />
        ))}
      </View>
      <Text style={{ fontSize: 12, color: t.sub }}>Good</Text>
      <View style={{ width: 12 }} />
      <View style={{ width: 10, height: 10, borderRadius: 3, borderWidth: 1, borderColor: t.border }} />
      <Text style={{ fontSize: 12, color: t.sub }}>No entries</Text>
    </View>
  );
}

const SOURCE: Record<string, string> = { checkin: 'check-in', chat: 'chat', voice: 'talk', capture: 'note' };
export function dayDetail(d: Day): string {
  if (d.score === null) return 'Nothing logged';
  const from = Object.entries(d.sources)
    .map(([k, n]) => `${n} ${SOURCE[k] ?? k}${n! > 1 ? 's' : ''}`)
    .join(' · ');
  const label = MOOD_META[d.mood!].label;
  const word = scoreWord(d.score);
  return `${MOOD_META[d.mood!].emoji} ${label}${word === label ? '' : ` · ${word}`} (${signed(d.score)}) · from ${from}`;
}
const dateLabel = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Calendar heatmap: one square per day, weeks as columns (Monday on top), coloured by the day's
 * mood. Tap a day for its details.
 */
export function Heatmap({ days, width }: { days: Day[]; width: number }) {
  const t = useTheme();
  // pad the start so columns are whole Monday-first weeks
  const lead = (days[0].date.getDay() + 6) % 7;
  const cells: (Day | null)[] = [...Array<null>(lead).fill(null), ...days];
  const cols = Math.ceil(cells.length / 7);
  const gap = 3;
  const labelW = 22;
  const size = Math.max(10, Math.floor((width - labelW - gap * (cols - 1)) / cols));
  const [sel, setSel] = useState<Day | undefined>(days[days.length - 1]);
  const todayKey = days[days.length - 1].key;

  // month names over the first column of each month
  const months: { col: number; label: string }[] = [];
  for (let c = 0; c < cols; c++) {
    const first = cells.slice(c * 7, c * 7 + 7).find((x): x is Day => !!x && x.date.getDate() <= 7);
    if (first && (!months.length || months[months.length - 1].label !== first.date.toLocaleDateString('en-IN', { month: 'short' }))) months.push({ col: c, label: first.date.toLocaleDateString('en-IN', { month: 'short' }) });
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ height: 16, marginLeft: labelW }}>
        {months.map((m) => (
          <Text key={`${m.col}${m.label}`} style={{ position: 'absolute', left: m.col * (size + gap), fontSize: 12, color: t.sub }}>
            {m.label}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: labelW, gap }}>
          {['M', '', 'W', '', 'F', '', 'S'].map((l, i) => (
            <Text key={i} style={{ height: size, fontSize: 11, lineHeight: size, color: t.sub }}>
              {l}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap }}>
          {Array.from({ length: cols }, (_, c) => (
            <View key={c} style={{ gap }}>
              {cells.slice(c * 7, c * 7 + 7).map((d, r) =>
                d ? (
                  <Pressable
                    key={d.key}
                    onPress={() => setSel(d)}
                    accessibilityRole="button"
                    accessibilityLabel={`${dateLabel(d.date)}: ${dayDetail(d)}`}
                    hitSlop={1}
                    style={{
                      width: size,
                      height: size,
                      borderRadius: 4,
                      backgroundColor: d.score === null ? 'transparent' : scoreColor(d.score),
                      borderWidth: d.score === null || sel?.key === d.key || d.key === todayKey ? (sel?.key === d.key ? 2 : 1) : 0,
                      borderColor: sel?.key === d.key ? t.text : d.key === todayKey ? t.sub : t.border,
                    }}
                  />
                ) : (
                  <View key={`pad${r}`} style={{ width: size, height: size }} />
                ),
              )}
            </View>
          ))}
        </View>
      </View>
      {sel ? (
        <View style={{ padding: 12, borderRadius: 14, backgroundColor: t.cardAlt, gap: 2 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }}>{sel.key === todayKey ? 'Today' : dateLabel(sel.date)}</Text>
          <Text style={{ fontSize: 14, color: t.sub }}>{dayDetail(sel)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The last 30 days as a line on a Low–Okay–Good axis, with tomorrow's forecast as a dashed
 * step. Days with nothing logged break the line. Tap anywhere to read a day.
 */
export function TrendChart({ days, forecast, width }: { days: Day[]; forecast: Forecast | null; width: number }) {
  const t = useTheme();
  const H = 170;
  const padL = 44;
  const padR = 14;
  const padT = 10;
  const padB = 24;
  const n = days.length + (forecast ? 1 : 0);
  const x = (i: number) => padL + (i * (width - padL - padR)) / Math.max(1, n - 1);
  const y = (s: number) => padT + ((1 - s) / 2) * (H - padT - padB);
  const [sel, setSel] = useState<number>();

  // the line, broken where a day has no entries
  let d = '';
  let pen = false;
  days.forEach((day, i) => {
    if (day.score === null) return void (pen = false);
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(day.score).toFixed(1)} `;
    pen = true;
  });
  const lastIdx = [...days.keys()].reverse().find((i) => days[i].score !== null);

  const pick = (px: number) => {
    const i = Math.round(((px - padL) / (width - padL - padR)) * (n - 1));
    setSel(Math.max(0, Math.min(n - 1, i)));
  };
  const isForecast = forecast && sel === days.length;
  const selDay = sel !== undefined && sel < days.length ? days[sel] : undefined;

  return (
    <View style={{ gap: 8 }}>
      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        accessibilityLabel="Mood over the last 30 days. Tap to read a day."
      >
        <Svg width={width} height={H}>
          {/* recessive guides: Good, Okay, Low */}
          {[1, 0, -1].map((v) => (
            <Line key={v} x1={padL} x2={width - padR} y1={y(v * 0.8)} y2={y(v * 0.8)} stroke={v === 0 ? '#d6d2cc' : '#ece9e4'} strokeWidth={1} strokeDasharray={v === 0 ? undefined : '3 4'} />
          ))}
          {sel !== undefined ? <Line x1={x(sel)} x2={x(sel)} y1={padT} y2={H - padB} stroke={t.faint} strokeWidth={1} /> : null}
          <Path d={d} stroke={t.text} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {forecast && lastIdx !== undefined ? (
            <>
              <Line x1={x(lastIdx)} y1={y(days[lastIdx].score!)} x2={x(days.length)} y2={y(forecast.score)} stroke={t.sub} strokeWidth={2} strokeDasharray="4 4" />
              <Circle cx={x(days.length)} cy={y(forecast.score)} r={5} fill={t.bg} stroke={t.sub} strokeWidth={2} />
            </>
          ) : null}
          {days.map((day, i) =>
            day.score === null ? null : <Circle key={day.key} cx={x(i)} cy={y(day.score)} r={sel === i ? 6 : 4.5} fill={scoreColor(day.score)} stroke={t.bg} strokeWidth={2} />,
          )}
          <Rect x={0} y={0} width={1} height={1} fill="transparent" />
        </Svg>
        {/* axis words */}
        {[
          ['Good', 0.8],
          ['Okay', 0],
          ['Low', -0.8],
        ].map(([l, v]) => (
          <Text key={l as string} style={{ position: 'absolute', left: 0, top: y(v as number) - 8, fontSize: 12, color: t.sub }}>
            {l}
          </Text>
        ))}
        <Text style={{ position: 'absolute', left: padL, bottom: 2, fontSize: 12, color: t.sub }}>{dateLabel(days[0].date)}</Text>
        <Text style={{ position: 'absolute', right: padR, bottom: 2, fontSize: 12, color: t.sub }}>{forecast ? 'Tomorrow' : 'Today'}</Text>
      </View>
      <Text style={{ fontSize: 14, color: t.sub, minHeight: 20 }}>
        {isForecast
          ? `Tomorrow (forecast): ${MOOD_META[forecast!.mood].emoji} ${MOOD_META[forecast!.mood].label} · ${scoreWord(forecast!.score)}`
          : selDay
            ? `${dateLabel(selDay.date)}: ${dayDetail(selDay)}`
            : 'Tap the chart to read a day.'}
      </Text>
    </View>
  );
}

/** Average mood by weekday: bars up (orange) for good, down (blue) for low, from an "Okay" baseline. */
export function WeekdayBars({ values, width }: { values: (number | null)[]; width: number }) {
  const t = useTheme();
  const order = [1, 2, 3, 4, 5, 6, 0];
  const names = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const H = 120;
  const half = H / 2;
  const bw = Math.min(26, (width - 6 * 10) / 7);
  const [sel, setSel] = useState<number>();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ height: H, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: half, height: 1, backgroundColor: '#d6d2cc' }} />
        {order.map((wd) => {
          const v = values[wd];
          const h = v === null ? 0 : Math.max(4, Math.abs(v) * (half - 6));
          return (
            <Pressable key={wd} onPress={() => setSel(wd)} accessibilityLabel={`${names[wd]}: ${v === null ? 'not enough yet' : scoreWord(v)}`} style={{ width: bw + 8, height: H, alignItems: 'center' }}>
              {v === null ? (
                <View style={{ position: 'absolute', top: half - 2, width: bw, height: 4, borderRadius: 2, backgroundColor: t.cardAlt }} />
              ) : (
                <View
                  style={{
                    position: 'absolute',
                    width: bw,
                    height: h,
                    top: v >= 0 ? half - h : half,
                    backgroundColor: scoreColor(v),
                    // rounded at the data end only
                    borderTopLeftRadius: v >= 0 ? 4 : 0,
                    borderTopRightRadius: v >= 0 ? 4 : 0,
                    borderBottomLeftRadius: v < 0 ? 4 : 0,
                    borderBottomRightRadius: v < 0 ? 4 : 0,
                    borderWidth: sel === wd ? 2 : 0,
                    borderColor: t.text,
                  }}
                />
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {order.map((wd) => (
          <Text key={wd} style={{ width: bw + 8, textAlign: 'center', fontSize: 12, color: sel === wd ? t.text : t.sub, fontWeight: sel === wd ? '600' : '400' }}>
            {names[wd].slice(0, 3)}
          </Text>
        ))}
      </View>
      <Text style={{ fontSize: 14, color: t.sub }}>{sel === undefined ? 'Tap a day of the week.' : values[sel] === null ? `${names[sel]}: not enough entries yet.` : `${names[sel]}: usually ${scoreWord(values[sel]!).toLowerCase()} (${signed(values[sel]!)}).`}</Text>
    </View>
  );
}

/** How often each mood came up, most common first, as labelled bars in the mood's place on the scale. */
export function MoodMix({ items }: { items: { mood: Mood; count: number }[] }) {
  const t = useTheme();
  const total = items.reduce((a, b) => a + b.count, 0);
  const max = Math.max(...items.map((i) => i.count));
  return (
    <View style={{ gap: 10 }}>
      {items.map((i) => (
        <View key={i.mood} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ width: 104, fontSize: 14, color: t.text }}>
            {MOOD_META[i.mood].emoji} {MOOD_META[i.mood].label}
          </Text>
          <View style={{ flex: 1, height: 12 }}>
            <View style={{ width: `${(i.count / max) * 100}%`, height: 12, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: scoreColor(MOOD_META[i.mood].valence) }} />
          </View>
          <Text style={{ width: 40, textAlign: 'right', fontSize: 14, color: t.sub }}>{Math.round((i.count / total) * 100)}%</Text>
        </View>
      ))}
    </View>
  );
}
