import { useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { Icon } from '../../components/icons';
import { type, useTheme } from '../../components/theme';
import { Button, Chip, Empty, Field, ListRow, Screen, Section, Tap, toast } from '../../components/ui';
import { addMemory, forgetMemory, togglePin } from '../../lib/journal';
import { getState, useStore } from '../../lib/store';
import type { MemoryKind } from '../../lib/types';

const FILTERS: { id: 'all' | 'pinned' | MemoryKind; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'preference', label: 'Likes' },
  { id: 'event', label: 'Events' },
  { id: 'goal', label: 'Goals' },
  { id: 'fact', label: 'Facts' },
];

/** Everything the companion knows is visible, pinnable, and deletable here. */
export default function Memories() {
  const t = useTheme();
  const memories = useStore((s) => s.memories);
  const name = useStore((s) => s.character.name);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');

  const shown = [...memories]
    .reverse()
    .filter((m) => (filter === 'all' ? true : filter === 'pinned' ? m.pinned : m.kind === filter))
    .filter((m) => !q || m.text.toLowerCase().includes(q.toLowerCase()));

  const exportAll = () => {
    const s = getState();
    Share.share({ message: JSON.stringify({ memories: s.memories, people: s.people, dates: s.dates, moods: s.moods, notes: s.notes }, null, 2) });
  };

  const action = (icon: 'pin' | 'trash', label: string, onPress: () => void, on = false) => (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} scaleTo={0.8} style={{ padding: 6 }}>
      <Icon name={icon} size={20} color={on ? t.text : t.faint} strokeWidth={2} />
    </Tap>
  );

  return (
    <Screen title="Memories" subtitle={`What ${name} remembers. Pin what matters most; forget anything.`}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field value={draft} onChangeText={setDraft} placeholder={`Teach ${name} something`} style={{ flex: 1 }} onSubmitEditing={() => { if (draft.trim()) { addMemory(draft, 'fact', 'user'); setDraft(''); toast('Remembered', 'bookmark'); } }} />
        <Button label="Add" disabled={!draft.trim()} onPress={() => { addMemory(draft, 'fact', 'user'); setDraft(''); toast('Remembered', 'bookmark'); }} />
      </View>

      <View style={{ gap: 12 }}>
        <Field value={q} onChangeText={setQ} placeholder="Search" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => (
            <Chip key={f.id} label={f.label} active={filter === f.id} onPress={() => setFilter(f.id)} />
          ))}
        </ScrollView>
      </View>

      <Section>
        {shown.length === 0 ? <Empty>Nothing here yet. Memories appear as you chat, or say “remember that…”.</Empty> : null}
        {shown.map((m, i) => (
          <ListRow
            key={m.id}
            first={i === 0}
            title={m.text}
            subtitle={`${m.source === 'user' ? 'You told me' : 'I noticed'} · ${new Date(m.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}`}
            right={
              <View style={{ flexDirection: 'row' }}>
                {action('pin', m.pinned ? 'Unpin' : 'Pin', () => { togglePin(m.id); toast(m.pinned ? 'Unpinned' : 'Pinned', 'pin'); }, m.pinned)}
                {action('trash', 'Forget', () => { forgetMemory(m.id); toast('Forgotten', 'trash'); })}
              </View>
            }
          />
        ))}
      </Section>

      <Pressable onPress={exportAll} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}>
        <Text style={[type.small, { color: t.sub }]}>Export everything</Text>
      </Pressable>
    </Screen>
  );
}
