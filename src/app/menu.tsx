import { router, type Href } from 'expo-router';
import { Text, View } from 'react-native';
import type { IconName } from '../components/icons';
import { type, useTheme } from '../components/theme';
import { IconTap, ListRow, Section } from '../components/ui';
import { useStore } from '../lib/store';

const ITEMS: { icon: IconName; label: string; sub: string; href: Href }[] = [
  { icon: 'mic', label: 'Notes', sub: 'Dictate your day, read it back', href: '/notes' },
  { icon: 'heart', label: 'Mood journal', sub: 'Your moods, patterns and forecast', href: '/moods' },
  { icon: 'book', label: 'Journal', sub: 'Moods, habits and dates', href: '/journal' },
  { icon: 'people', label: 'People', sub: 'The people in your life', href: '/people' },
  { icon: 'bookmark', label: 'Memories', sub: 'What your companion remembers', href: '/memories' },
  { icon: 'sliders', label: 'Settings', sub: 'Look, voice and privacy', href: '/settings' },
];

/** The menu behind the top-left button. */
export default function Menu() {
  const t = useTheme();
  const name = useStore((s) => s.character.name);
  return (
    // a centred column on big screens (on the web these open as full pages)
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[type.title, { color: t.text }]}>{name} & you</Text>
          <IconTap icon="close" label="Close" color={t.sub} onPress={() => router.back()} />
        </View>
        <Section>
          {ITEMS.map((i, n) => (
            <ListRow
              key={i.label}
              first={n === 0}
              icon={i.icon}
              title={i.label}
              subtitle={i.sub}
              chevron
              onPress={() => {
                router.back();
                router.push(i.href);
              }}
            />
          ))}
        </Section>
      </View>
    </View>
  );
}
