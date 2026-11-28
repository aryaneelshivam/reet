import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { type, useTheme } from '../components/theme';
import { Button, Check, Empty, Field, IconTap, ListRow, Section, toast } from '../components/ui';
import { capped, setState, uid, useStore } from '../lib/store';
import { parseWhen, stripWhen } from '../lib/timeparse';
import { scheduleLocalNotification } from '../lib/tools/actions';

const when = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** To-dos and reminders, behind the top-right checklist button. */
export default function Tasks() {
  const t = useTheme();
  const tasks = useStore((s) => s.tasks);
  const name = useStore((s) => s.character.name);
  const [draft, setDraft] = useState('');
  const open = tasks.filter((x) => !x.done).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
  const done = tasks
    .filter((x) => x.done)
    .slice(-5)
    .reverse();

  const add = async () => {
    const raw = draft.trim();
    if (!raw) return;
    const due = parseWhen(raw);
    const text = (due ? stripWhen(raw) : raw).replace(/^(remind me to|to)\s+/i, '') || raw;
    const notificationId = due ? await scheduleLocalNotification(`${name} here`, `Just a nudge: ${text}`, due) : undefined;
    setState((s) => ({ tasks: capped([...s.tasks, { id: uid(), text, due: due?.getTime(), done: false, createdAt: Date.now(), notificationId }], 500) }));
    setDraft('');
    toast(due ? `Reminder set for ${when(due.getTime())}` : 'Added to your list');
  };

  const toggle = (id: string) =>
    setState((s) => ({
      tasks: s.tasks.map((x) => {
        if (x.id !== id) return x;
        if (!x.done && x.notificationId && Platform.OS !== 'web') Notifications.cancelScheduledNotificationAsync(x.notificationId).catch(() => {});
        return { ...x, done: !x.done };
      }),
    }));

  const box = (checked: boolean, id: string, text: string) => <Check checked={checked} onToggle={() => toggle(id)} label={text} />;

  return (
    // a centred column on big screens (on the web these open as full pages)
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[type.title, { color: t.text }]}>To-do</Text>
          <IconTap icon="close" label="Close" color={t.sub} onPress={() => router.back()} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field value={draft} onChangeText={setDraft} onSubmitEditing={add} placeholder="Add a to-do, e.g. call Sam at 5pm" returnKeyType="done" style={{ flex: 1 }} />
          <Button label="Add" onPress={add} disabled={!draft.trim()} />
        </View>
        <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 40 }}>
          <Section>
            {open.length === 0 ? <Empty>Nothing to do. You can also just tell {name}: “remind me to…”</Empty> : null}
            {open.map((x, i) => (
              <ListRow key={x.id} first={i === 0} lead={box(false, x.id, x.text)} title={x.text} subtitle={x.due ? when(x.due) : undefined} onPress={() => toggle(x.id)} />
            ))}
          </Section>
          {done.length > 0 ? (
            <Section label="Done">
              {done.map((x, i) => (
                <ListRow key={x.id} first={i === 0} lead={box(true, x.id, x.text)} title={x.text} muted onPress={() => toggle(x.id)} />
              ))}
            </Section>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}
