import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Highlighted } from '../../components/Highlighted';
import { Icon } from '../../components/icons';
import { type, useTheme } from '../../components/theme';
import { Empty, Grid, Screen, Tap } from '../../components/ui';
import { titleFrom } from '../../lib/highlight';
import { MOOD_META } from '../../lib/persona';
import { useStore } from '../../lib/store';

/** Every note, newest first, with a big button to dictate a new one. */
export default function Notes() {
  const t = useTheme();
  const notes = useStore((s) => s.notes);
  const name = useStore((s) => s.character.name);
  const list = [...notes].reverse();
  return (
    <Screen size="wide" title="Notes" subtitle={`Talk through your day and ${name} writes it down.`}>
      <Tap
        onPress={() => router.push('/dictate')}
        accessibilityRole="button"
        accessibilityLabel="Dictate a note"
        scaleTo={0.97}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: t.accent }}
      >
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="mic" color="#FFFFFF" size={24} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '600' }}>Dictate a note</Text>
          <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14 }}>Your thoughts, your day, anything</Text>
        </View>
      </Tap>

      {list.length === 0 ? <Empty>Your notes will appear here.</Empty> : null}
      {/* a grid of cards on big screens, a list on phones */}
      <Grid min={300}>
        {list.map((n) => {
          const mood = n.mood ? MOOD_META[n.mood] : undefined;
          return (
            <Tap
              key={n.id}
              onPress={() => router.push({ pathname: '/note/[id]', params: { id: n.id } })}
              accessibilityRole="button"
              scaleTo={0.98}
              style={{ padding: 16, gap: 8, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[type.h2, { color: t.text, flex: 1 }]} numberOfLines={1}>
                  {n.title ?? titleFrom(n.text)}
                </Text>
                {mood ? <Text style={{ fontSize: 18 }}>{mood.emoji}</Text> : null}
              </View>
              <Highlighted text={n.text} numberOfLines={3} style={{ fontSize: 15, lineHeight: 22, color: t.sub }} />
              <Text style={[type.small, { color: t.faint }]}>
                {new Date(n.createdAt).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                {n.kind === 'thought' ? ' · Thought' : n.kind === 'journal' ? ' · Dictated' : ''}
              </Text>
            </Tap>
          );
        })}
      </Grid>
    </Screen>
  );
}
