import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Reaction } from '../buddy/Buddy';
import type { Avatar } from '../buddy/avatar';
import { Character } from '../character/Character';
import { Icon } from '../icons';
import { PulseRing, feedback } from '../ui';
import { type, useTheme } from '../theme';
import type { Expression } from '../../lib/types';

/**
 * The pieces onboarding is built from: the character with a speech bubble that types itself out
 * (they "talk" while it types), a journey bar whose milestones pop as you go, confetti bursts,
 * "unlocked" rewards and staggered entrances. Plain RN Animated, on the native driver where it can be.
 */
const ND = Platform.OS !== 'web';
export const CONFETTI = ['#FF6F86', '#FFB547', '#6CC4A1', '#7AA7FF', '#B38CFF', '#FFD86B'];

// ---------------------------------------------------------------------------------------------
/** Fades and rises in after `delay` ms; `from` sets the direction (positive x = from the right). */
export function In({ children, delay = 0, y = 18, x = 0, style }: { children: ReactNode; delay?: number; y?: number; x?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay, useNativeDriver: ND, speed: 9, bounciness: 7 }).start();
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) },
            { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [x, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------------------------
/** A soft coloured glow that breathes behind the character. */
export function Halo({ color, size }: { color: string; size: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(v, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.9] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.04] }) }],
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          width: size * 0.7,
          height: size * 0.7,
          borderRadius: size,
          backgroundColor: '#FFFFFF',
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.25] }),
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
/** Confetti from the centre of its parent. Change `fire` (e.g. Date.now()) to set it off. */
export function Burst({ fire, count = 22, spread = 150, colors = CONFETTI, style }: { fire: number; count?: number; spread?: number; colors?: string[]; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  const parts = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const d = spread * (0.55 + Math.random() * 0.6);
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.85, s: 6 + Math.random() * 7, c: colors[i % colors.length], round: i % 3 === 0, spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360) };
      }),
    // a fresh scatter for every burst
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fire, count, spread],
  );
  useEffect(() => {
    if (!fire) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, [fire, v]);
  if (!fire) return null;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }, style]}>
      {parts.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            width: p.s,
            height: p.round ? p.s : p.s * 0.45,
            borderRadius: p.round ? p.s / 2 : 2,
            backgroundColor: p.c,
            opacity: v.interpolate({ inputRange: [0, 0.08, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
              // out, then a little gravity
              { translateY: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, p.dy, p.dy + 40] }) },
              { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
              { scale: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.2, 1.15, 0.7] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
/** A speech bubble that types itself out. The space for the whole line is kept, so nothing jumps. */
export function Speech({ text, onTyping, speed = 22 }: { text: string; onTyping?: (typing: boolean) => void; speed?: number }) {
  const t = useTheme();
  const [n, setN] = useState(0);
  const pop = useRef(new Animated.Value(0)).current;
  const cb = useRef(onTyping);
  cb.current = onTyping;
  useEffect(() => {
    setN(0);
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, useNativeDriver: ND, speed: 14, bounciness: 10 }).start();
    cb.current?.(true);
    let k = 0;
    const id = setInterval(() => {
      k += 1;
      setN(k);
      if (k >= text.length) {
        clearInterval(id);
        cb.current?.(false);
      }
    }, speed);
    return () => {
      clearInterval(id);
      cb.current?.(false);
    };
  }, [text, speed, pop]);
  return (
    <Animated.View
      style={{
        alignSelf: 'center',
        maxWidth: 340,
        opacity: pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
        transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      {/* tail, pointing up at the character */}
      <View style={{ position: 'absolute', top: -7, alignSelf: 'center', width: 16, height: 16, backgroundColor: t.card, borderLeftWidth: 1, borderTopWidth: 1, borderColor: t.border, transform: [{ rotate: '45deg' }] }} />
      <View style={{ backgroundColor: t.card, borderRadius: 22, borderWidth: 1, borderColor: t.border, paddingHorizontal: 18, paddingVertical: 13, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 }}>
        <Text style={[type.body, { color: t.text, textAlign: 'center' }]} accessibilityLabel={text}>
          {text.slice(0, n)}
          <Text style={{ color: 'transparent' }}>{text.slice(n)}</Text>
        </Text>
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------------------------
const QUIPS: { line: string; react: Reaction['kind']; expr: Expression }[] = [
  { line: 'Hehe, that tickles!', react: 'tickle', expr: 'happy' },
  { line: 'Boop! Right back at you.', react: 'boop', expr: 'happy' },
  { line: 'Hi hi hi!', react: 'wave', expr: 'happy' },
  { line: 'Aww. I like you already.', react: 'love', expr: 'love' },
  { line: 'Okay okay, I’m paying attention!', react: 'surprise', expr: 'surprised' },
];

/**
 * The character on every step: a breathing glow, the character (tap them: they react and say
 * something), and their speech bubble. `react` lets the step make them react to what you do.
 */
export function Guide({
  avatar,
  expression,
  line,
  react,
  size = 190,
  halo,
  view = 'close',
}: {
  view?: 'close' | 'full';
  avatar: Avatar;
  expression: Expression;
  line: string;
  react?: Reaction;
  size?: number;
  halo: string;
}) {
  const [talking, setTalking] = useState(false);
  const [quip, setQuip] = useState<{ i: number; key: number } | null>(null);
  const [burst, setBurst] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const turn = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  // a new line from the step wins over a quip
  useEffect(() => setQuip(null), [line]);

  const poke = () => {
    feedback('light');
    const i = turn.current++ % QUIPS.length;
    setQuip({ i, key: Date.now() });
    if (i === 3) setBurst(Date.now());
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setQuip(null), 2600);
  };
  const q = quip ? QUIPS[quip.i] : null;
  const box = size * 1.25;
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <View style={{ width: box, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {/* the close-up fades into the page at the neck, so its glow sits up around the head */}
        <View style={{ position: 'absolute', top: view === 'close' ? -size * 0.04 : size * 0.02, alignItems: 'center', justifyContent: 'center', width: box, height: size * (view === 'close' ? 0.88 : 1) }}>
          <Halo color={halo} size={size * (view === 'close' ? 0.86 : 0.95)} />
        </View>
        <Character look={{ avatar }} view={view} size={size} expression={q?.expr ?? expression} talking={talking} react={q ? { kind: q.react, key: quip!.key } : react} onPress={poke} idle="lively" />
        <Burst fire={burst} count={14} spread={size * 0.7} />
      </View>
      <Speech text={q?.line ?? line} onTyping={setTalking} />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
/** One milestone on the journey bar: pops with a check when it's passed, pulses while it's current. */
function Milestone({ state, last }: { state: 'done' | 'now' | 'todo'; last: boolean }) {
  const t = useTheme();
  const v = useRef(new Animated.Value(state === 'done' ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: state === 'done' ? 1 : 0, useNativeDriver: ND, speed: 12, bounciness: 16 }).start();
  }, [state, v]);
  const D = last ? 26 : 16;
  return (
    <View style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
      {state === 'now' ? <PulseRing color={last ? t.pop : t.accent} size={D + 6} speed={1500} /> : null}
      <View style={{ width: D, height: D, borderRadius: D / 2, backgroundColor: last ? (state === 'todo' ? t.card : t.pop) : state === 'todo' ? t.card : t.accent, borderWidth: 2, borderColor: last ? t.pop : state === 'todo' ? t.faint : t.accent, alignItems: 'center', justifyContent: 'center' }}>
        {last ? (
          <Icon name="heart" size={14} color={state === 'todo' ? t.pop : '#FFFFFF'} strokeWidth={2.6} />
        ) : (
          <Animated.View style={{ transform: [{ scale: v }], opacity: v }}>
            <Icon name="check" size={10} color="#FFFFFF" strokeWidth={3.4} />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

/** The progress header: a track that fills toward a heart at the end, one milestone per step. */
export function Journey({ count, at }: { count: number; at: number }) {
  const t = useTheme();
  const fill = useRef(new Animated.Value(at)).current;
  useEffect(() => {
    Animated.spring(fill, { toValue: at, useNativeDriver: false, speed: 6, bounciness: 6 }).start();
  }, [at, fill]);
  const max = Math.max(1, count - 1);
  return (
    <View style={{ flex: 1, height: 26, justifyContent: 'center' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max, now: at }}>
      <View style={{ position: 'absolute', left: 13, right: 13, height: 4, borderRadius: 2, backgroundColor: t.cardAlt, overflow: 'hidden' }}>
        <Animated.View style={{ height: 4, borderRadius: 2, backgroundColor: t.accent, width: fill.interpolate({ inputRange: [0, max], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {Array.from({ length: count }, (_, i) => (
          <Milestone key={i} last={i === count - 1} state={i < at ? 'done' : i === at ? 'now' : 'todo'} />
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
/** "Unlocked · …": rises in under the header, waits, and floats away. Change `k` to show it. */
export function Reward({ text, k }: { text: string; k: number }) {
  const t = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!k) return;
    v.setValue(0);
    Animated.sequence([
      Animated.spring(v, { toValue: 1, useNativeDriver: ND, speed: 12, bounciness: 12 }),
      Animated.delay(1700),
      Animated.timing(v, { toValue: 2, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: ND }),
    ]).start();
  }, [k, v]);
  if (!k || !text) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 60, left: 0, right: 0, alignItems: 'center', zIndex: 10 }}>
      <Animated.View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 9,
          borderRadius: 999,
          backgroundColor: t.accent,
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
          opacity: v.interpolate({ inputRange: [0, 0.4, 1, 2], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [-14, 0, -18] }) },
            { scale: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0.8, 1, 0.96] }) },
          ],
        }}
      >
        <Text style={{ fontSize: 15 }}>✨</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>{text}</Text>
      </Animated.View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
/** A small hint card: "Tip · …". */
export function Tip({ children, delay = 500 }: { children: ReactNode; delay?: number }) {
  const t = useTheme();
  return (
    <In delay={delay} y={10}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', alignSelf: 'center', maxWidth: 360, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: t.accentSoft }}>
        <Text style={{ fontSize: 16 }}>💡</Text>
        <Text style={[type.small, { color: t.sub, flexShrink: 1 }]}>{children}</Text>
      </View>
    </In>
  );
}

// ---------------------------------------------------------------------------------------------
/** A moving sheen across a bar, so a download looks alive even when the number barely moves. */
export function Shimmer({ width }: { width: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, bottom: 0, width: 60, backgroundColor: 'rgba(255,255,255,0.45)', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-60, Math.max(60, width)] }) }, { skewX: '-20deg' }] }}
    />
  );
}

// ---------------------------------------------------------------------------------------------
const SKIES: [string, string][] = [
  ['#FFD9A8', '#FFF4DE'], // morning
  ['#8EC9FF', '#DDF0FF'], // midday
  ['#FF9A8B', '#FFD3A5'], // evening
  ['#2B2D5B', '#5A4C8C'], // night
];

/** The check-in sky: the colour, sun and moon slide to the time picked (0 morning .. 3 night). */
export function Sky({ at, label }: { at: number; label: string }) {
  const [w, setW] = useState(300);
  const v = useRef(new Animated.Value(at)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: at, useNativeDriver: ND, speed: 6, bounciness: 5 }).start();
  }, [at, v]);
  const H = 150;
  const x = (f: number) => f * w - 22;
  const night = at === 3;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H, borderRadius: 24, overflow: 'hidden' }}>
      {SKIES.map((c, j) => (
        <Animated.View key={j} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: v.interpolate({ inputRange: [j - 1, j, j + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' }) }}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={`sky${j}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c[0]} />
                <Stop offset="1" stopColor={c[1]} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#sky${j})`} />
          </Svg>
        </Animated.View>
      ))}
      {/* stars at night */}
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: v.interpolate({ inputRange: [2, 3], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
        {[[0.12, 0.2], [0.3, 0.12], [0.55, 0.25], [0.7, 0.1], [0.86, 0.3], [0.42, 0.42], [0.2, 0.5]].map(([sx, sy], k) => (
          <View key={k} style={{ position: 'absolute', left: sx * w, top: sy * H, width: k % 2 ? 3 : 4, height: k % 2 ? 3 : 4, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
        ))}
      </Animated.View>
      {/* the sun travels an arc; at night it's the moon */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 44,
          height: 44,
          transform: [
            { translateX: v.interpolate({ inputRange: [0, 1, 2, 3], outputRange: [x(0.2), x(0.5), x(0.78), x(0.72)] }) },
            { translateY: v.interpolate({ inputRange: [0, 1, 2, 3], outputRange: [62, 22, 58, 26] }) },
          ],
        }}
      >
        <Animated.View style={{ position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFC94A', shadowColor: '#FFB300', shadowOpacity: 0.7, shadowRadius: 16, opacity: v.interpolate({ inputRange: [2, 2.6], outputRange: [1, 0], extrapolate: 'clamp' }) }} />
        <Animated.View style={{ position: 'absolute', width: 40, height: 40, left: 2, top: 2, borderRadius: 20, backgroundColor: '#F5F1FF', overflow: 'hidden', opacity: v.interpolate({ inputRange: [2.4, 3], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
          <View style={{ position: 'absolute', left: 12, top: -6, width: 40, height: 40, borderRadius: 20, backgroundColor: '#3B3670' }} />
        </Animated.View>
      </Animated.View>
      {/* a soft horizon */}
      <View style={{ position: 'absolute', left: -20, right: -20, bottom: -40, height: 80, borderRadius: 200, backgroundColor: night ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.45)' }} />
      <View style={{ position: 'absolute', left: 18, bottom: 14 }}>
        <Text style={{ fontSize: 26, fontWeight: '700', letterSpacing: -0.5, color: night ? '#FFFFFF' : '#2A2230' }}>{label}</Text>
      </View>
    </View>
  );
}
