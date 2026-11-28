import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { dayDetail, Heatmap, MoodMix, ScaleKey, scoreWord, TrendChart, WeekdayBars } from '../../components/moods/charts';
import { type, useTheme } from '../../components/theme';
import { Button, Chip, Columns, Row, Screen, Section, useBreakpoint, usePageWidth } from '../../components/ui';
import { forecast, lastDays, mix, patterns, weekdayAverages } from '../../lib/moodStats';
import { MOOD_META } from '../../lib/persona';
import { useStore } from '../../lib/store';

/**
 * The mood journal: each day's mood (worked out from check-ins, chats, voice and dictated notes),
 * tomorrow's forecast, a colour calendar of the last few months, the month's trend, the mix of
 * moods, weekday patterns, and patterns spotted along the way.
 */
export default function Moods() {
  const t = useTheme();
  const s = useStore((x) => x);
  // charts are drawn to a width: the page's, or the right-hand column's on big screens
  const { wide } = useBreakpoint();
  const page = usePageWidth('wide');
  const SPLIT = 0.42;
  const inner = (wide ? (page - 24) * (1 - SPLIT) : page) - 32;
  const [list, setList] = useState(false);

  const heat = useMemo(() => lastDays(s, 7 * 17), [s.moods]);
  const month = heat.slice(-30);
  const fc = useMemo(() => forecast(s), [s.moods]);
  const insights = useMemo(() => patterns(s), [s.moods, s.habits, s.people]);
  const moodMix = useMemo(() => mix(s, 30), [s.moods]);
  const wd = useMemo(() => weekdayAverages(s), [s.moods]);
  const today = heat[heat.length - 1];
  const logged = heat.filter((d) => d.score !== null).length;

  if (!s.moods.length) {
    return (
      <Screen title="Mood journal" subtitle="Your moods over time, and the patterns in them.">
        <View style={{ padding: 20, gap: 14, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
          <Text style={[type.body, { color: t.text }]}>Nothing here yet. Your mood journal fills itself in as you:</Text>
          <Text style={[type.body, { color: t.sub }]}>
            • dictate notes about your day{'\n'}• chat or talk with {s.character.name}
            {'\n'}• tap a face in the daily check-in
          </Text>
          <Button label="Dictate today’s note" onPress={() => router.push('/dictate')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen size="wide" title="Mood journal" subtitle="Worked out from your notes, chats and check-ins, on your phone.">
      <Columns
        split={SPLIT}
        left={
          <>
            {/* today and tomorrow */}
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Tile
                label="Today"
                big={today.mood ? MOOD_META[today.mood].emoji : '—'}
                title={today.mood ? MOOD_META[today.mood].label : 'Not logged yet'}
                sub={
                  today.score !== null
                    ? `${scoreWord(today.score) === (today.mood && MOOD_META[today.mood].label) ? '' : `${scoreWord(today.score)} · `}from ${today.count} ${today.count === 1 ? 'entry' : 'entries'}`
                    : 'Dictate a note or check in'
                }
              />
              <Tile
                label="Tomorrow"
                big={fc ? MOOD_META[fc.mood].emoji : '…'}
                title={fc ? MOOD_META[fc.mood].label : 'Learning'}
                sub={fc ? (fc.confidence < 0.4 ? 'A rough guess so far' : fc.confidence < 0.8 ? 'A fair guess' : 'Based on your patterns') : 'Needs 3 days of moods'}
              />
            </View>

            <Section label="Patterns">
              <View style={{ padding: 16, gap: 12 }}>
                {insights.length ? (
                  insights.slice(0, 5).map((i) => (
                    <View key={i.text} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                      <Text style={{ fontSize: 20 }}>{i.icon}</Text>
                      <Text style={[type.body, { color: t.text, flex: 1 }]}>{i.text}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={[type.body, { color: t.sub }]}>Patterns show up after a few days of moods ({logged} so far). Keep talking and dictating.</Text>
                )}
              </View>
            </Section>

            {moodMix.length ? (
              <Section label="How you’ve felt · last 30 days">
                <View style={{ padding: 16 }}>
                  <MoodMix items={moodMix} />
                </View>
              </Section>
            ) : null}
          </>
        }
        right={
          <>
            <Section label="Mood calendar">
              <View style={{ padding: 16, gap: 12 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <ScaleKey />
                </Row>
                <Row>
                  <Chip label="Calendar" active={!list} onPress={() => setList(false)} />
                  <Chip label="List" active={list} onPress={() => setList(true)} />
                </Row>
                {list ? (
                  <View style={{ gap: 8 }}>
                    {[...heat]
                      .reverse()
                      .filter((d) => d.score !== null)
                      .slice(0, 30)
                      .map((d) => (
                        <View key={d.key} style={{ flexDirection: 'row', gap: 10 }}>
                          <Text style={{ width: 92, fontSize: 14, color: t.sub }}>{d.date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
                          <Text style={{ flex: 1, fontSize: 14, color: t.text }}>{dayDetail(d)}</Text>
                        </View>
                      ))}
                  </View>
                ) : (
                  <Heatmap days={heat} width={inner} />
                )}
              </View>
            </Section>

            <Section label="Last 30 days">
              <View style={{ padding: 16 }}>
                <TrendChart days={month} forecast={fc} width={inner} />
              </View>
            </Section>

            <Section label="By day of the week">
              <View style={{ padding: 16 }}>
                <WeekdayBars values={wd} width={inner} />
              </View>
            </Section>
          </>
        }
      />
    </Screen>
  );
}

function Tile({ label, big, title, sub }: { label: string; big: string; title: string; sub: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, padding: 16, gap: 4, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
      <Text style={[type.label, { color: t.sub }]}>{label}</Text>
      <Text style={{ fontSize: 34, marginTop: 4 }}>{big}</Text>
      <Text style={[type.h2, { color: t.text }]}>{title}</Text>
      <Text style={[type.small, { color: t.sub }]}>{sub}</Text>
    </View>
  );
}
