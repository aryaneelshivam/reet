import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Switch, Text, TextInput, useWindowDimensions, View, type PressableProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { HELPLINES } from '../lib/safety';
import { Icon, type IconName } from './icons';
import { type, useTheme } from './theme';

const ND = Platform.OS !== 'web';

// ---- responsive layout ---------------------------------------------------------------------
/** Mobile first: phones are the default; these widths switch on roomier layouts. */
export const BREAK = { tablet: 600, wide: 900 };
/** the widest a page's content gets: reading pages, and pages with columns or grids */
export const PAGE = { narrow: 640, wide: 1100 };

/** Where we are: `wide` (desktop, landscape tablets) gets columns; `tablet` gets roomier spacing. */
export function useBreakpoint() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= BREAK.wide, tablet: width >= BREAK.tablet };
}

/** The width a page's content actually has (for charts and anything drawn to a size). */
export function usePageWidth(size: 'narrow' | 'wide' = 'narrow') {
  const { width, wide, tablet } = useBreakpoint();
  const pad = tablet ? 32 : 20;
  return Math.min(width, size === 'wide' && wide ? PAGE.wide : PAGE.narrow) - pad * 2;
}

/**
 * Two columns on wide screens, one after the other on phones. Each column stacks its children
 * with the page's gap. `split` is the left column's share (0..1).
 */
export function Columns({ left, right, split = 0.5, gap = 24 }: { left: ReactNode; right: ReactNode; split?: number; gap?: number }) {
  const { wide } = useBreakpoint();
  if (!wide)
    return (
      <>
        {left}
        {right}
      </>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      <View style={{ flex: split, minWidth: 0, gap: 22 }}>{left}</View>
      <View style={{ flex: 1 - split, minWidth: 0, gap: 22 }}>{right}</View>
    </View>
  );
}

/** Cards in as many columns as fit (each at least `min` wide); one column on phones. */
export function Grid({ children, min = 300, gap = 12 }: { children: ReactNode[]; min?: number; gap?: number }) {
  const [w, setW] = useState(0);
  const cols = w ? Math.max(1, Math.min(4, Math.floor((w + gap) / (min + gap)))) : 1;
  const cell = cols > 1 ? (w - gap * (cols - 1)) / cols : undefined;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: cols > 1 ? 'row' : 'column', flexWrap: 'wrap', gap, alignItems: cols > 1 ? 'flex-start' : 'stretch' }}>
      {children.map((c, i) => (
        <View key={i} style={cell ? { width: cell } : undefined}>
          {c}
        </View>
      ))}
    </View>
  );
}

/** Haptic feedback (phones only): 'select' for picking, 'light'/'medium' for taps, 'success' when something is done. */
export function feedback(kind: 'select' | 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A pressable that gives way under your finger: it shrinks a little on press and springs back
 * on release, with a haptic tick on phones. The building block for every button here.
 */
export function Tap({
  children,
  style,
  scaleTo = 0.96,
  haptic = 'select',
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { children?: ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number; haptic?: 'select' | 'light' | 'medium' | false }) {
  const s = useRef(new Animated.Value(1)).current;
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        Animated.spring(s, { toValue: scaleTo, useNativeDriver: ND, speed: 50, bounciness: 0 }).start();
        if (haptic) feedback(haptic);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        Animated.spring(s, { toValue: 1, useNativeDriver: ND, speed: 16, bounciness: 12 }).start();
        onPressOut?.(e);
      }}
      style={[style, { transform: [{ scale: s }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * A page: back arrow, a large title and optional subtitle, then the content.
 * Leave `title` out for a bare screen (the chat panel).
 */
export function Screen({
  children,
  title,
  subtitle,
  right,
  back = true,
  scroll = true,
  size = 'narrow',
  style,
}: {
  children: ReactNode;
  /** 'wide': pages with columns or grids use more of a big screen; 'narrow' keeps reading width */
  size?: 'narrow' | 'wide';
  title?: string;
  subtitle?: string;
  /** actions on the right of the top bar */
  right?: ReactNode;
  back?: boolean;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const { wide, tablet } = useBreakpoint();
  const maxWidth = size === 'wide' && wide ? PAGE.wide : PAGE.narrow;
  const pad = tablet ? 32 : 20;
  // the top bar lines up with the page, not the window's far edges
  const top =
    title !== undefined ? (
      <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: pad - 10, width: '100%', maxWidth: maxWidth + 20, alignSelf: 'center' }}>
        {back ? <IconTap icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : <View />}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>{right}</View>
      </View>
    ) : null;
  const heading =
    title !== undefined ? (
      <View style={{ gap: 6, marginBottom: 6 }}>
        <Text style={[type.title, { color: t.text }, wide && { fontSize: 36, letterSpacing: -0.8 }]}>{title}</Text>
        {subtitle ? <Text style={[type.body, { color: t.sub }]}>{subtitle}</Text> : null}
      </View>
    ) : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      {/* the keyboard pushes the page up instead of covering what you're typing in (both platforms:
          Expo's Android apps are edge-to-edge, so the window doesn't shrink for it) */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {top}
      {scroll ? (
        <ScrollView contentContainerStyle={[{ paddingHorizontal: pad, paddingTop: title !== undefined ? 0 : 20, paddingBottom: 60, gap: 22, width: '100%', maxWidth: maxWidth + pad * 2, alignSelf: 'center' }, style]} keyboardShouldPersistTaps="handled">
          {heading}
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, style]}>
          {heading ? <View style={{ paddingHorizontal: pad, width: '100%', maxWidth: maxWidth + pad * 2, alignSelf: 'center' }}>{heading}</View> : null}
          {children}
        </View>
      )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A 44pt icon-only button. */
export function IconTap({ icon, label, onPress, color, size = 24 }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number }) {
  const t = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} scaleTo={0.84} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} color={color ?? t.text} size={size} strokeWidth={2} />
    </Tap>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.title, { color: t.text }]}>{children}</Text>
      {sub ? <Text style={[type.body, { color: t.sub }]}>{sub}</Text> : null}
    </View>
  );
}

/** A labelled group. Put ListRows inside for a list, or anything else in a padded Card. */
export function Section({ label, right, children }: { label?: string; right?: ReactNode; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {label || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, minHeight: 20 }}>
          {label ? <Text style={[type.label, { color: t.sub }]}>{label}</Text> : <View />}
          {right}
        </View>
      ) : null}
      <View style={{ backgroundColor: t.card, borderRadius: 18, borderWidth: 1, borderColor: t.border, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/** One line in a Section: optional icon, title, subtitle, and something on the right. */
export function ListRow({
  icon,
  lead,
  title,
  subtitle,
  right,
  onPress,
  chevron,
  first,
  muted,
  danger,
}: {
  icon?: IconName;
  /** anything in the icon spot (a dot, an emoji, a checkbox) */
  lead?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  first?: boolean;
  muted?: boolean;
  danger?: boolean;
}) {
  const t = useTheme();
  const [pressed, setPressed] = useState(false);
  const lineStyle = { borderTopWidth: first ? 0 : 1, borderTopColor: t.border };
  const text = (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[type.body, { color: danger ? t.danger : muted ? t.sub : t.text, textDecorationLine: muted ? 'line-through' : 'none' }]}>{title}</Text>
      {subtitle ? <Text style={[type.small, { color: t.sub }]}>{subtitle}</Text> : null}
    </View>
  );
  const chev = chevron ? <Icon name="chevronRight" color={t.faint} size={20} strokeWidth={2} /> : null;
  const iconEl = icon ? <Icon name={icon} color={t.text} size={22} strokeWidth={1.9} /> : null;
  if (!onPress)
    return (
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 }, lineStyle]}>
        {iconEl ?? lead}
        {text}
        {right}
        {chev}
      </View>
    );
  // A tappable row. `lead` (e.g. a checkbox) and `right` (e.g. a delete button) can be buttons of
  // their own, so they sit beside the row's tap area rather than inside it: a button can't contain
  // another button (on the web that's invalid HTML, and nested touchables fight over the press).
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, backgroundColor: pressed ? t.accentSoft : 'transparent' }, lineStyle]}>
      {iconEl ? null : lead}
      <Pressable
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 12 }}
      >
        {iconEl}
        {text}
        {right ? null : chev}
      </Pressable>
      {right}
      {right ? chev : null}
    </View>
  );
}

/** react-native-web colours the "on" thumb teal unless told otherwise. */
const WEB_THUMB = { activeThumbColor: '#FFFFFF' } as object;

export function ToggleRow({ title, subtitle, value, onChange, first }: { title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; first?: boolean }) {
  const t = useTheme();
  return (
    <ListRow
      first={first}
      title={title}
      subtitle={subtitle}
      right={
        <Switch
          value={value}
          onValueChange={(x) => {
            feedback('select');
            onChange(x);
          }}
          trackColor={{ true: t.text, false: t.border }}
          thumbColor="#FFFFFF"
          {...WEB_THUMB}
        />
      }
    />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderRadius: 18, padding: 16, gap: 12, borderWidth: 1, borderColor: t.border }, style]}>{children}</View>;
}

export function H2({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={[type.h2, { color: t.text }]}>{children}</Text>
      {right}
    </View>
  );
}

export function Body({ children, sub, style }: { children: ReactNode; sub?: boolean; style?: StyleProp<any> }) {
  const t = useTheme();
  return <Text style={[type.body, { color: sub ? t.sub : t.text }, style]}>{children}</Text>;
}

/** The browser's focus ring clashes with the filled field style. */
const NO_WEB_OUTLINE = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as object;

export function Field(props: TextInputProps) {
  const t = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.sub}
      {...props}
      style={[{ minHeight: 52, backgroundColor: t.cardAlt, borderRadius: 14, paddingHorizontal: 16, fontSize: 17, color: t.text }, NO_WEB_OUTLINE, props.style]}
    />
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  /** 'soft' is the same as 'secondary' */
  kind?: 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const k = kind === 'soft' ? 'secondary' : kind;
  const bg = k === 'primary' ? t.accent : k === 'secondary' ? t.cardAlt : 'transparent';
  const fg = k === 'primary' ? '#FFFFFF' : k === 'danger' ? t.danger : k === 'ghost' ? t.sub : t.text;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      haptic={k === 'primary' ? 'light' : 'select'}
      scaleTo={0.97}
      style={[{ backgroundColor: bg, minHeight: 54, borderRadius: 27, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }, style]}
    >
      <Text style={{ color: fg, fontSize: 17, fontWeight: '600' }}>{label}</Text>
    </Tap>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      scaleTo={0.92}
      style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: active ? t.accent : t.cardAlt }}
    >
      <Text style={{ color: active ? '#FFFFFF' : t.text, fontSize: 15, fontWeight: '500' }}>{label}</Text>
    </Tap>
  );
}

/** A full-width choice with a radio dot: for picking one of a few options. */
export function Choice({ title, subtitle, active, onPress }: { title: string; subtitle?: string; active: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      scaleTo={0.98}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: t.card, borderWidth: active ? 2 : 1, borderColor: active ? t.accent : t.border }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.h2, { color: t.text }]}>{title}</Text>
        {subtitle ? <Text style={[type.small, { color: t.sub }]}>{subtitle}</Text> : null}
      </View>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: active ? t.accent : t.faint, alignItems: 'center', justifyContent: 'center' }}>
        {active ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} /> : null}
      </View>
    </Tap>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }, style]}>{children}</View>;
}

export function Empty({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[type.small, { color: t.sub, padding: 16 }]}>{children}</Text>;
}

/** Shown whenever crisis language is detected. Real people, one tap away. */
export function HelpCard({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: t.border, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 4 }}>
      <Text style={[type.h2, { color: t.text }]}>You don't have to carry this alone</Text>
      <Text style={[type.body, { color: t.sub }]}>I'm here with you, and talking to a real person right now can really help. These lines are free and confidential.</Text>
      {HELPLINES.map((h) => (
        <Pressable key={h.label} onPress={() => Linking.openURL(h.url)} style={{ borderRadius: 14, padding: 14, backgroundColor: t.cardAlt }}>
          <Text style={{ color: t.sub, fontSize: 13 }}>{h.region}</Text>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: '600' }}>{h.label}</Text>
        </Pressable>
      ))}
      <Button label="I'm okay for now" kind="ghost" onPress={onClose} />
    </View>
  );
}

// ---------------------------------------------------------------- toasts

type ToastMsg = { text: string; icon: IconName; key: number };
let showToast: ((m: ToastMsg) => void) | null = null;

/** A small confirmation that slides up from the bottom ("Remembered", "Saved"…), with a haptic tick. */
export function toast(text: string, icon: IconName = 'check', haptic: 'success' | 'light' | false = 'success') {
  if (haptic) feedback(haptic);
  showToast?.({ text, icon, key: Date.now() });
}

/** Mount once, at the root. */
export function ToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    showToast = setMsg;
    return () => {
      showToast = null;
    };
  }, []);
  useEffect(() => {
    if (!msg) return;
    y.setValue(0);
    const a = Animated.sequence([
      Animated.spring(y, { toValue: 1, useNativeDriver: ND, speed: 14, bounciness: 8 }),
      Animated.delay(1700),
      Animated.timing(y, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: ND }),
    ]);
    a.start(({ finished }) => finished && setMsg(null));
    return () => a.stop();
  }, [msg?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!msg) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 90, alignItems: 'center' }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderRadius: 24,
          backgroundColor: t.accent,
          opacity: y,
          transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: y.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        <Icon name={msg.icon} color="#FFFFFF" size={18} strokeWidth={2.6} />
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>{msg.text}</Text>
      </Animated.View>
    </View>
  );
}

/** A round checkbox that pops when ticked, with a success tick on phones. */
export function Check({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label?: string }) {
  const t = useTheme();
  const s = useRef(new Animated.Value(checked ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: checked ? 1 : 0, useNativeDriver: ND, speed: 18, bounciness: 14 }).start();
  }, [checked, s]);
  return (
    <Tap
      onPress={() => {
        feedback(checked ? 'select' : 'success');
        onToggle();
      }}
      haptic={false}
      scaleTo={0.8}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: checked ? t.accent : t.faint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Animated.View style={{ position: 'absolute', width: 26, height: 26, borderRadius: 13, backgroundColor: t.accent, transform: [{ scale: s }] }} />
        <Animated.View style={{ opacity: s, transform: [{ scale: s }] }}>
          <Icon name="check" color="#FFFFFF" size={16} strokeWidth={3} />
        </Animated.View>
      </View>
    </Tap>
  );
}

/** A soft ring that keeps expanding and fading behind a live control (a listening mic, a waiting dot). */
export function PulseRing({ color, size, speed = 1300 }: { color: string; size: number; speed?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: speed, easing: Easing.out(Easing.quad), useNativeDriver: ND }));
    loop.start();
    return () => loop.stop();
  }, [v, speed]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
      }}
    />
  );
}
