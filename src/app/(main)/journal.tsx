import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { type, useTheme } from '../../components/theme';
import { Button, Check, Chip, Columns, Empty, Field, IconTap, ListRow, Row, Screen, Section, toast } from '../../components/ui';
import { addDate, logHabit, streak } from '../../lib/journal';
import { daysUntil, MOOD_META } from '../../lib/persona';
import { dayKey, setState, useStore } from '../../lib/store';
import type { Mood } from '../../lib/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Journal() {
  const t = useTheme();
  const moods = useStore((s) => s.moods);
  const habits = useStore((s) => s.habits);
  const dates = useStore((s) => s.dates);
  const notes = useStore((s) => s.notes);
  const experiences = useStore((s) => s.experiences);
  const [newHabit, setNewHabit] = useState('');
  const [addingDate, setAddingDate] = useState(false);
  const [dTitle, setDTitle] = useState('');
  const [dDay, setDDay] = useState('');
  const [dMonth, setDMonth] = useState(new Date().getMonth());

  // Last 14 days of mood: the most intense entry each day.
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const key = dayKey(d);
    const top = moods.filter((m) => dayKey(m.at) === key).sort((a, b) => b.intensity - a.intensity)[0];
    return { key, label: d.toLocaleDateString([], { weekday: 'narrow' }), mood: top?.mood as Mood | undefined };
  });
  const counts = moods.slice(-30).reduce<Record<string, number>>((acc, m) => ((acc[m.mood] = (acc[m.mood] ?? 0) + 1), acc), {});
  const topMood = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as Mood | undefined;
  const upcoming = [...dates]
    .map((d) => ({ d, days: daysUntil(d.date, d.recurring) }))
    .filter((x) => x.days >= 0)
    .sort((a, b) => a.days - b.days);

  const addHabit = () => {
    if (!newHabit.trim()) return;
    setState((s) => ({ habits: [...s.habits, { id: Math.random().toString(36).slice(2), name: newHabit.trim(), emoji: '✨', log: [], observed: false }] }));
    toast('Habit added', 'check');
    setNewHabit('');
  };

  return (
    <Screen size="wide" title="Journal" subtitle="Your days, noted quietly as we talk.">
      <Columns
        left={
          <>
            <Section label="Mood · last two weeks">
              <View style={{ padding: 16, gap: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {days.map((d) => (
                    <View key={d.key} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
                      <View style={{ height: 56, justifyContent: 'flex-end' }}>
                        <View style={{ width: 10, borderRadius: 5, height: d.mood ? 12 + (MOOD_META[d.mood].valence + 1) * 20 : 4, backgroundColor: d.mood ? MOOD_META[d.mood].color : t.cardAlt }} />
                      </View>
                      <Text style={{ fontSize: 11, color: t.sub }}>{d.label}</Text>
                    </View>
                  ))}
                </View>
                <Text style={[type.small, { color: t.sub }]}>
                  {topMood ? `Lately you’ve mostly felt ${MOOD_META[topMood].label.toLowerCase()}.` : 'Tell me how you feel, or tap a face on the home screen, and your moods show up here.'}
                </Text>
              </View>
              <ListRow title="Mood journal" subtitle="Calendar, trends, patterns and forecast" chevron onPress={() => router.push('/moods')} />
            </Section>

            <Section label="Habits">
              {habits.length === 0 ? <Empty>I’ll notice habits as you mention them (“I went for a walk”), or add one below.</Empty> : null}
              {habits.map((h, i) => {
                const done = h.log.includes(dayKey());
                const n = streak(h);
                return (
                  <ListRow
                    key={h.id}
                    first={i === 0}
                    title={h.name}
                    subtitle={`${n ? `${n}-day streak` : 'Start a streak today'}${h.observed ? ' · noticed by your companion' : ''}`}
                    right={<Check checked={done} onToggle={() => logHabit(h.name)} label={`Done ${h.name} today`} />}
                  />
                );
              })}
              <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: habits.length ? 1 : 0, borderTopColor: t.border }}>
                <Field value={newHabit} onChangeText={setNewHabit} onSubmitEditing={addHabit} placeholder="New habit" style={{ flex: 1 }} />
                <Button label="Add" kind="secondary" disabled={!newHabit.trim()} onPress={addHabit} />
              </View>
            </Section>

            <Section label="Important dates" right={<IconTap icon={addingDate ? 'close' : 'plus'} label={addingDate ? 'Cancel' : 'Add a date'} size={20} color={t.sub} onPress={() => setAddingDate((a) => !a)} />}>
              {upcoming.length === 0 && !addingDate ? <Empty>Mention a birthday or anniversary and I’ll save it, or tap + to add one.</Empty> : null}
              {upcoming.slice(0, 8).map(({ d, days: n }, i) => (
                <ListRow
                  key={d.id}
                  first={i === 0}
                  title={d.title}
                  subtitle={n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`}
                  right={<IconTap icon="trash" label={`Delete ${d.title}`} size={20} color={t.faint} onPress={() => setState((s) => ({ dates: s.dates.filter((x) => x.id !== d.id) }))} />}
                />
              ))}
              {addingDate ? (
                <View style={{ padding: 12, gap: 10, borderTopWidth: upcoming.length ? 1 : 0, borderTopColor: t.border }}>
                  <Field value={dTitle} onChangeText={setDTitle} placeholder="e.g. Sam’s birthday" />
                  <Row>
                    <Field value={dDay} onChangeText={(v) => setDDay(v.replace(/\D/g, '').slice(0, 2))} placeholder="Day" keyboardType="number-pad" style={{ width: 72 }} />
                    {MONTHS.map((m, i) => (
                      <Chip key={m} label={m} active={dMonth === i} onPress={() => setDMonth(i)} />
                    ))}
                  </Row>
                  <Button
                    label="Save date"
                    disabled={!dTitle.trim() || !dDay || +dDay < 1 || +dDay > 31}
                    onPress={() => {
                      const iso = `${new Date().getFullYear()}-${String(dMonth + 1).padStart(2, '0')}-${dDay.padStart(2, '0')}`;
                      addDate(dTitle.trim(), iso, /birthday/i.test(dTitle) ? 'birthday' : /anniversary/i.test(dTitle) ? 'anniversary' : 'milestone');
                      toast('Date saved', 'check');
                      setDTitle('');
                      setDDay('');
                      setAddingDate(false);
                    }}
                  />
                </View>
              ) : null}
            </Section>
          </>
        }
        right={
          <>
            <Section label="Notes and thoughts">
              {notes.length === 0 ? <Empty>Notes and thoughts you capture land here.</Empty> : null}
              {notes
                .slice(-15)
                .reverse()
                .map((n, i) => (
                  <ListRow
                    key={n.id}
                    first={i === 0}
                    title={n.title ?? n.text}
                    subtitle={`${n.kind === 'thought' ? 'Thought' : n.kind === 'journal' ? 'Dictated' : 'Note'} · ${new Date(n.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}`}
                    onPress={() => router.push({ pathname: '/note/[id]', params: { id: n.id } })}
                    right={<IconTap icon="trash" label="Delete" size={20} color={t.faint} onPress={() => setState((s) => ({ notes: s.notes.filter((x) => x.id !== n.id) }))} />}
                  />
                ))}
            </Section>

            <Section label="Moments together">
              {experiences.length === 0 ? <Empty>Breathing, check-ins and milestones we share are kept here.</Empty> : null}
              {experiences
                .slice(-12)
                .reverse()
                .map((e, i) => (
                  <ListRow key={e.id} first={i === 0} title={e.title} right={<Text style={[type.small, { color: t.sub }]}>{new Date(e.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text>} />
                ))}
            </Section>
          </>
        }
      />
    </Screen>
  );
}
