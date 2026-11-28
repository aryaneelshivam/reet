import { useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CharacterView } from '../../lib/types';
import {
  ACCENT_COLORS,
  BANGLES,
  BROW_STYLES,
  BUILDS,
  CHEEKS,
  EARRINGS,
  EARS,
  EYE_COLORS,
  EYE_SHAPES,
  FABRICS,
  FACE_SHAPES,
  FACIAL_HAIR,
  FOOTWEAR,
  FRAME_COLORS,
  GLASSES,
  HAIR_COLORS,
  HAIR_JEWELS,
  HAIR_STYLES,
  HAT_COLORS,
  HEADWEAR,
  MARKS,
  MOUTHS,
  NECKLACES,
  NOSE_RINGS,
  NOSES,
  OUTFIT_COLORS,
  OUTFIT_INFO,
  OUTFITS,
  PANTS_COLORS,
  PRESETS,
  presetOf,
  randomAvatar,
  shade,
  SHOE_COLORS,
  SKIN_TONES,
  type Avatar,
} from '../buddy/avatar';
import { Buddy, type Reaction, type ReactionKind } from '../buddy/Buddy';
import { Portrait } from '../buddy/Portrait';
import { Icon, type IconName } from '../icons';
import { useTheme } from '../theme';
import { Tap } from '../ui';

type ColorKey = 'skin' | 'hairColor' | 'eyeColor' | 'glassesColor' | 'hatColor' | 'outfitColor' | 'accent' | 'pants' | 'shoes';
type OptionKey =
  | 'build'
  | 'face'
  | 'ears'
  | 'cheeks'
  | 'freckles'
  | 'mark'
  | 'hair'
  | 'hairJewel'
  | 'eyes'
  | 'brows'
  | 'nose'
  | 'noseRing'
  | 'mouth'
  | 'glasses'
  | 'earrings'
  | 'necklace'
  | 'bangles'
  | 'mehendi'
  | 'facialHair'
  | 'headwear'
  | 'outfit'
  | 'fabric'
  | 'footwear';
type Option = { value: string | boolean; label: string };

type Section =
  | { type: 'presets'; title: string }
  | { type: 'colors'; title: string; key: ColorKey; colors: string[]; when?: (a: Avatar) => boolean }
  | { type: 'tiles'; title: string; key: OptionKey; options: Option[]; frame?: 'head' | 'body' | 'feet'; note?: string };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const opts = (list: readonly string[], names: Record<string, string> = {}): Option[] => list.map((v) => ({ value: v, label: names[v] ?? cap(v) }));
const yesNo = (no: string, yes: string): Option[] => [
  { value: false, label: no },
  { value: true, label: yes },
];

/** The editor's tabs. `view` is where the preview camera goes while that tab is open. */
const TABS: { id: string; icon: IconName; label: string; view: CharacterView; sections: Section[] }[] = [
  {
    id: 'body',
    icon: 'body',
    label: 'Body',
    view: 'full',
    sections: [
      { type: 'presets', title: 'Start from' },
      { type: 'colors', title: 'Skin tone', key: 'skin', colors: SKIN_TONES },
      { type: 'tiles', title: 'Build', key: 'build', options: opts(BUILDS), frame: 'body' },
    ],
  },
  {
    id: 'face',
    icon: 'face',
    label: 'Face',
    view: 'close',
    sections: [
      { type: 'tiles', title: 'Face shape', key: 'face', options: opts(FACE_SHAPES) },
      { type: 'tiles', title: 'Bindi and tilak', key: 'mark', options: opts(MARKS, { none: 'None', bindi: 'Bindi', fancyBindi: 'Fancy bindi', tilak: 'Tilak', mole: 'Beauty spot' }) },
      { type: 'tiles', title: 'Cheeks', key: 'cheeks', options: opts(CHEEKS) },
      { type: 'tiles', title: 'Freckles', key: 'freckles', options: yesNo('No freckles', 'Freckles') },
      { type: 'tiles', title: 'Ears', key: 'ears', options: opts(EARS) },
    ],
  },
  {
    id: 'eyes',
    icon: 'eyes',
    label: 'Eyes',
    view: 'close',
    sections: [
      { type: 'colors', title: 'Eye colour', key: 'eyeColor', colors: EYE_COLORS },
      { type: 'tiles', title: 'Eyes', key: 'eyes', options: opts(EYE_SHAPES) },
      { type: 'tiles', title: 'Eyebrows', key: 'brows', options: opts(BROW_STYLES) },
    ],
  },
  {
    id: 'mouth',
    icon: 'smile',
    label: 'Nose and mouth',
    view: 'close',
    sections: [
      { type: 'tiles', title: 'Nose', key: 'nose', options: opts(NOSES) },
      { type: 'tiles', title: 'Nose ring', key: 'noseRing', options: opts(NOSE_RINGS, { none: 'None', stud: 'Nose pin', nath: 'Nath' }) },
      { type: 'tiles', title: 'Mouth', key: 'mouth', options: opts(MOUTHS) },
    ],
  },
  {
    id: 'hair',
    icon: 'comb',
    label: 'Hair',
    view: 'close',
    sections: [
      { type: 'colors', title: 'Hair colour', key: 'hairColor', colors: HAIR_COLORS },
      { type: 'tiles', title: 'Hairstyle', key: 'hair', options: opts(HAIR_STYLES, { choti: 'Choti', braids: 'Two plaits', puffs: 'Pigtails', sidePart: 'Side parting', quiff: 'Puff' }) },
      { type: 'tiles', title: 'Gajra and maang tikka', key: 'hairJewel', options: opts(HAIR_JEWELS, { none: 'None', gajra: 'Gajra', tikka: 'Maang tikka', both: 'Both' }) },
    ],
  },
  {
    id: 'jewellery',
    icon: 'gem',
    label: 'Jewellery',
    view: 'close',
    sections: [
      { type: 'tiles', title: 'Earrings', key: 'earrings', options: opts(EARRINGS, { none: 'None', jhumka: 'Jhumka', chandbali: 'Chandbali' }) },
      { type: 'tiles', title: 'Necklace', key: 'necklace', options: opts(NECKLACES, { none: 'None', mala: 'Mala' }) },
      { type: 'tiles', title: 'Bangles', key: 'bangles', options: opts(BANGLES, { none: 'None', glass: 'Glass', gold: 'Gold', kada: 'Kada' }), frame: 'body' },
      { type: 'tiles', title: 'Mehendi', key: 'mehendi', options: yesNo('No mehendi', 'Mehendi'), frame: 'body' },
      { type: 'tiles', title: 'Glasses', key: 'glasses', options: opts(GLASSES, { none: 'No glasses', cat: 'Cat-eye' }) },
      { type: 'colors', title: 'Frame colour', key: 'glassesColor', colors: FRAME_COLORS, when: (a) => a.glasses !== 'none' },
    ],
  },
  {
    id: 'facial',
    icon: 'mustache',
    label: 'Facial hair',
    view: 'close',
    sections: [{ type: 'tiles', title: 'Facial hair', key: 'facialHair', options: opts(FACIAL_HAIR, { none: 'Clean-shaven', curled: 'Curled moustache', mustache: 'Moustache', full: 'Long beard' }), note: 'Uses the hair colour.' }],
  },
  {
    id: 'hat',
    icon: 'hat',
    label: 'Headwear',
    view: 'close',
    sections: [
      { type: 'tiles', title: 'Headwear', key: 'headwear', options: opts(HEADWEAR, { none: 'Nothing', dupatta: 'Dupatta', hijab: 'Hijab', dastar: 'Dastar', patka: 'Patka', pagri: 'Pagri', gandhiTopi: 'Gandhi topi', taqiyah: 'Topi' }) },
      { type: 'colors', title: 'Colour', key: 'hatColor', colors: HAT_COLORS, when: (a) => a.headwear !== 'none' },
    ],
  },
  {
    id: 'outfit',
    icon: 'hanger',
    label: 'Outfit',
    view: 'full',
    sections: [
      {
        type: 'tiles',
        title: 'Outfit',
        key: 'outfit',
        options: opts(OUTFITS, { salwar: 'Salwar kameez', anarkali: 'Anarkali', lehenga: 'Lehenga', nehru: 'Nehru jacket', dhoti: 'Dhoti kurta' }),
        frame: 'body',
      },
      { type: 'colors', title: 'Colour', key: 'outfitColor', colors: OUTFIT_COLORS },
      { type: 'colors', title: 'Dupatta, blouse or jacket', key: 'accent', colors: ACCENT_COLORS, when: (a) => OUTFIT_INFO[a.outfit].usesAccent },
      { type: 'tiles', title: 'Fabric', key: 'fabric', options: opts(FABRICS, { plain: 'Plain', zari: 'Zari border', bandhani: 'Bandhani', block: 'Block print' }), frame: 'body' },
      { type: 'colors', title: 'Churidar, salwar or dhoti', key: 'pants', colors: PANTS_COLORS, when: (a) => OUTFIT_INFO[a.outfit].legs !== 'none' },
      { type: 'tiles', title: 'Footwear', key: 'footwear', options: opts(FOOTWEAR, { jutti: 'Juttis', kolhapuri: 'Kolhapuris' }), frame: 'feet' },
      { type: 'colors', title: 'Footwear colour', key: 'shoes', colors: SHOE_COLORS },
    ],
  },
];

/** How the preview reacts to each change: it's trying on its new look. */
const REACT_TO: Partial<Record<keyof Avatar, ReactionKind>> = {
  skin: 'preen',
  build: 'sparkle',
  face: 'preen',
  ears: 'boop',
  cheeks: 'love',
  freckles: 'preen',
  mark: 'preen',
  hair: 'preen',
  hairColor: 'preen',
  hairJewel: 'love',
  eyes: 'boop',
  eyeColor: 'preen',
  brows: 'surprise',
  nose: 'boop',
  noseRing: 'preen',
  mouth: 'preen',
  glasses: 'nod',
  glassesColor: 'nod',
  earrings: 'nod',
  necklace: 'preen',
  bangles: 'cheer',
  mehendi: 'love',
  facialHair: 'preen',
  headwear: 'preen',
  hatColor: 'preen',
  outfit: 'sparkle',
  outfitColor: 'sparkle',
  accent: 'preen',
  fabric: 'sparkle',
  pants: 'preen',
  footwear: 'tickle',
  shoes: 'tickle',
};

/**
 * "Create Avatar": a live, animated preview on top, a row of category tabs, and swatches /
 * picture tiles for each part. The preview reacts to every change and its camera moves to the
 * face for face tabs and back to the full body for body and clothes. Used by onboarding and
 * Settings (src/app/avatar.tsx).
 */
export function AvatarBuilder({
  initial,
  title,
  onClose,
  onDone,
  footer,
}: {
  initial: Avatar;
  title: string;
  onClose: () => void;
  onDone: (a: Avatar) => void;
  /** extra content under the options */
  footer?: ReactNode;
}) {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const [avatar, setAvatar] = useState(initial);
  const [tabIndex, setTabIndex] = useState(0);
  const [react, setReact] = useState<Reaction>();
  const tab = TABS[tabIndex];
  /** big screens (tablets in landscape, desktop): the preview on the left, the options in a side column */
  const wide = width >= 860 && width > height;
  const SIDE = Math.min(560, Math.max(420, width * 0.42));
  const contentW = (wide ? SIDE : Math.min(width, 560)) - 32;
  const tile = Math.floor((contentW - 20) / 3);
  const previewH = wide ? Math.round(Math.min(height - 54 - 48, (width - SIDE) * 0.85, 680)) : Math.round(Math.min(height * 0.36, width * 0.85, 360));
  const n = parseInt(avatar.outfitColor.slice(1), 16);
  const light = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 200;
  const backdrop = light ? '#EEF1F6' : shade(avatar.outfitColor, 0.8);
  const dice = useRef(new Animated.Value(0)).current;

  const play = (kind: ReactionKind) => setReact({ kind, key: Date.now() });
  const set = <K extends keyof Avatar>(key: K, value: Avatar[K]) => {
    if (avatar[key] === value) return;
    setAvatar((a) => ({ ...a, [key]: value }));
    play(REACT_TO[key] ?? 'preen');
  };

  const swatches = (key: ColorKey, colors: string[]) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16, paddingVertical: 2 }}>
      {colors.map((c) => {
        const on = avatar[key].toUpperCase() === c.toUpperCase();
        return (
          <Tap
            key={c}
            onPress={() => set(key, c)}
            accessibilityRole="button"
            accessibilityLabel={`Colour ${c}`}
            accessibilityState={{ selected: on }}
            scaleTo={0.88}
            style={{ width: 54, height: 54, borderRadius: 16, borderWidth: on ? 3 : 2, borderColor: on ? t.accent : t.border, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}
          >
            <View style={{ width: on ? 34 : 38, height: on ? 34 : 38, borderRadius: 10, backgroundColor: c, borderWidth: c.toUpperCase() === '#FFFFFF' ? 1 : 0, borderColor: t.border }} />
          </Tap>
        );
      })}
    </ScrollView>
  );

  const tiles = (s: Extract<Section, { type: 'tiles' }>) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {s.options.map((o) => {
        const on = avatar[s.key] === o.value;
        const preview = { ...avatar, [s.key]: o.value } as Avatar;
        return (
          <Tap
            key={String(o.value)}
            onPress={() => set(s.key, o.value as never)}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            scaleTo={0.93}
            style={{ width: tile, height: tile, borderRadius: 18, borderWidth: on ? 3 : 2, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accentSoft : t.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
          >
            <Portrait avatar={preview} size={tile - 14} frame={s.frame} />
            <Text numberOfLines={1} style={{ position: 'absolute', bottom: 5, fontSize: 11, fontWeight: '600', color: on ? t.text : t.sub, backgroundColor: on ? t.accentSoft : t.card, paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' }}>
              {o.label}
            </Text>
          </Tap>
        );
      })}
    </View>
  );

  const presets = () => {
    const current = presetOf(avatar)?.id;
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16, paddingVertical: 2 }}>
        {PRESETS.map((p) => {
          const on = current === p.id;
          return (
            <Tap
              key={p.id}
              onPress={() => {
                setAvatar(p.avatar);
                play('wave');
              }}
              accessibilityRole="button"
              accessibilityLabel={`${p.label}, ${p.blurb}`}
              accessibilityState={{ selected: on }}
              scaleTo={0.93}
              style={{ width: 92, borderRadius: 18, borderWidth: on ? 3 : 2, borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accentSoft : t.card, alignItems: 'center', paddingBottom: 6, overflow: 'hidden' }}
            >
              <Portrait avatar={p.avatar} size={80} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: t.text }}>{p.label}</Text>
            </Tap>
          );
        })}
      </ScrollView>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.card }} edges={['top', 'bottom']}>
      {/* header: close · title · done */}
      <View style={{ height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Tap onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} scaleTo={0.85} style={{ width: 64, height: 44, alignItems: 'flex-start', justifyContent: 'center', paddingLeft: 8 }}>
          <Icon name="close" color={t.sub} size={24} />
        </Tap>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: t.sub }} numberOfLines={1}>
          {title}
        </Text>
        <Tap onPress={() => onDone(avatar)} accessibilityRole="button" accessibilityLabel="Done" hitSlop={8} haptic="light" scaleTo={0.9} style={{ width: 64, height: 44, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: t.accent, letterSpacing: 0.6 }}>DONE</Text>
        </Tap>
      </View>

      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
      {/* live preview */}
      <View style={{ height: wide ? undefined : previewH, flex: wide ? 1 : undefined, backgroundColor: backdrop, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Buddy avatar={avatar} view={tab.view} size={previewH} backdrop={backdrop} expression="happy" react={react} />
        <Tap
          onPress={() => {
            dice.setValue(0);
            Animated.timing(dice, { toValue: 1, duration: 420, useNativeDriver: Platform.OS !== 'web' }).start();
            setAvatar(randomAvatar());
            play('surprise');
            setTimeout(() => play('sparkle'), 650);
          }}
          accessibilityRole="button"
          accessibilityLabel="Surprise me: random look"
          haptic="light"
          scaleTo={0.85}
          style={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}
        >
          <Animated.View style={{ transform: [{ rotate: dice.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            <Icon name="dice" color={t.text} size={24} strokeWidth={2} />
          </Animated.View>
        </Tap>
      </View>

          <View style={{ width: SIDE, borderLeftWidth: 1, borderLeftColor: t.border }}>
      {/* category tabs */}
      <View style={{ borderBottomWidth: 1, borderBottomColor: t.border }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-around', paddingHorizontal: 4 }}>
          {TABS.map((x, i) => {
            const on = i === tabIndex;
            return (
              <Tap
                key={x.id}
                onPress={() => setTabIndex(i)}
                accessibilityRole="tab"
                accessibilityLabel={x.label}
                accessibilityState={{ selected: on }}
                scaleTo={0.86}
                style={{ minWidth: 48, height: 56, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: on ? t.accent : 'transparent' }}
              >
                <Icon name={x.icon} color={on ? t.accent : '#A8A2AE'} size={27} strokeWidth={1.9} />
              </Tap>
            );
          })}
        </ScrollView>
      </View>

      {/* options for the tab */}
      <ScrollView key={tab.id} contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: t.sub }}>{tab.label}</Text>
        {tab.sections.map((s) => {
          if (s.type === 'colors' && s.when && !s.when(avatar)) return null;
          return (
            <View key={s.title} style={{ gap: 12 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: t.text }}>{s.title}</Text>
              {s.type === 'presets' ? presets() : s.type === 'colors' ? swatches(s.key, s.colors) : tiles(s)}
              {s.type === 'tiles' && s.note ? <Text style={{ fontSize: 13, color: t.sub }}>{s.note}</Text> : null}
            </View>
          );
        })}
        {footer}
      </ScrollView>
          </View>
        </View>
      ) : (
        <>
      {/* live preview */}
      <View style={{ height: wide ? undefined : previewH, flex: wide ? 1 : undefined, backgroundColor: backdrop, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Buddy avatar={avatar} view={tab.view} size={previewH} backdrop={backdrop} expression="happy" react={react} />
        <Tap
          onPress={() => {
            dice.setValue(0);
            Animated.timing(dice, { toValue: 1, duration: 420, useNativeDriver: Platform.OS !== 'web' }).start();
            setAvatar(randomAvatar());
            play('surprise');
            setTimeout(() => play('sparkle'), 650);
          }}
          accessibilityRole="button"
          accessibilityLabel="Surprise me: random look"
          haptic="light"
          scaleTo={0.85}
          style={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}
        >
          <Animated.View style={{ transform: [{ rotate: dice.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            <Icon name="dice" color={t.text} size={24} strokeWidth={2} />
          </Animated.View>
        </Tap>
      </View>

      {/* category tabs */}
      <View style={{ borderBottomWidth: 1, borderBottomColor: t.border }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-around', paddingHorizontal: 4 }}>
          {TABS.map((x, i) => {
            const on = i === tabIndex;
            return (
              <Tap
                key={x.id}
                onPress={() => setTabIndex(i)}
                accessibilityRole="tab"
                accessibilityLabel={x.label}
                accessibilityState={{ selected: on }}
                scaleTo={0.86}
                style={{ minWidth: 48, height: 56, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: on ? t.accent : 'transparent' }}
              >
                <Icon name={x.icon} color={on ? t.accent : '#A8A2AE'} size={27} strokeWidth={1.9} />
              </Tap>
            );
          })}
        </ScrollView>
      </View>

      {/* options for the tab */}
      <ScrollView key={tab.id} contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: t.sub }}>{tab.label}</Text>
        {tab.sections.map((s) => {
          if (s.type === 'colors' && s.when && !s.when(avatar)) return null;
          return (
            <View key={s.title} style={{ gap: 12 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: t.text }}>{s.title}</Text>
              {s.type === 'presets' ? presets() : s.type === 'colors' ? swatches(s.key, s.colors) : tiles(s)}
              {s.type === 'tiles' && s.note ? <Text style={{ fontSize: 13, color: t.sub }}>{s.note}</Text> : null}
            </View>
          );
        })}
        {footer}
      </ScrollView>
        </>
      )}
    </SafeAreaView>
  );
}
