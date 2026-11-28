import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const ND = Platform.OS !== 'web';

export type EmoteKind = 'heart' | 'sparkle' | 'star' | 'z' | 'note' | 'drop' | 'exclaim';
export interface EmotesHandle {
  spawn: (kind: EmoteKind, count?: number) => void;
}

interface Live {
  id: number;
  kind: EmoteKind;
  x: number;
  y: number;
  dx: number;
  rise: number;
  size: number;
  v: Animated.Value;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Where each kind starts (body viewBox units, head centre ≈ 120,58) and how it drifts. */
function place(kind: EmoteKind, i: number, n: number) {
  switch (kind) {
    case 'heart':
      return { x: 120 + (i - (n - 1) / 2) * 17 + rand(-4, 4), y: 24 + rand(-3, 5), dx: rand(-9, 9), rise: rand(30, 42), size: rand(11, 15), delay: i * 130 };
    case 'sparkle':
    case 'star': {
      const a = rand(-Math.PI * 1.05, Math.PI * 0.05);
      return { x: 120 + Math.cos(a) * rand(40, 50), y: 58 + Math.sin(a) * rand(38, 48), dx: 0, rise: rand(4, 10), size: rand(9, 13), delay: i * 80 };
    }
    case 'z':
      return { x: 148 + i * 7, y: 30 - i * 5, dx: rand(10, 16), rise: rand(26, 34), size: 10 + i * 2, delay: i * 380 };
    case 'note':
      return { x: 150 + rand(-4, 4), y: 40, dx: rand(12, 20), rise: rand(28, 36), size: rand(11, 14), delay: i * 320 };
    case 'drop':
      return { x: 152, y: 42, dx: 1, rise: -12, size: 11, delay: 0 };
    case 'exclaim':
      return { x: 155, y: 20, dx: 0, rise: 6, size: 15, delay: 0 };
  }
}

function Icon({ kind, px }: { kind: EmoteKind; px: number }) {
  return (
    <Svg width={px} height={px} viewBox="0 0 24 24">
      {kind === 'heart' ? <Path d="M12 21 C2 14 2 6 7 4.5 C9.5 3.8 11.2 5 12 6.6 C12.8 5 14.5 3.8 17 4.5 C22 6 22 14 12 21 Z" fill="#FF6F86" /> : null}
      {kind === 'sparkle' ? <Path d="M12 1 C13 8 16 11 23 12 C16 13 13 16 12 23 C11 16 8 13 1 12 C8 11 11 8 12 1 Z" fill="#FFC83D" /> : null}
      {kind === 'star' ? <Path d="M12 2 L14.9 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.1 8.6 Z" fill="#FFC83D" stroke="#E0A100" strokeWidth={1} strokeLinejoin="round" /> : null}
      {kind === 'z' ? <Path d="M6 6 H18 L6 18 H18" stroke="#8C8791" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
      {kind === 'note' ? <Path d="M9.5 17.5 a3 3 0 1 1 -2 -2.8 V5 L19 3 V15 a3 3 0 1 1 -2 -2.8 V7 L9.5 8.6 Z" fill="#7C6FF0" /> : null}
      {kind === 'drop' ? (
        <>
          <Path d="M12 2 C12 2 5 10 5 15 a7 7 0 0 0 14 0 C19 10 12 2 12 2 Z" fill="#7CC4FF" />
          <Path d="M9 15 a3 3 0 0 0 2 3" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" fill="none" />
        </>
      ) : null}
      {kind === 'exclaim' ? (
        <>
          <Path d="M9.8 2.5 h4.4 l-0.8 12.5 h-2.8 Z" fill="#FFB020" />
          <Circle cx={12} cy={19.6} r={2.4} fill="#FFB020" />
        </>
      ) : null}
    </Svg>
  );
}

/**
 * Little symbols that pop out of the character and float away: hearts when loved, sparkles
 * when delighted, z's when sleepy, a drop when worried. `k` = pixels per viewBox unit.
 */
export const Emotes = forwardRef<EmotesHandle, { k: number }>(function Emotes({ k }, ref) {
  const [live, setLive] = useState<Live[]>([]);
  const next = useRef(1);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  useImperativeHandle(ref, () => ({
    spawn(kind, count = 1) {
      const born: Live[] = [];
      for (let i = 0; i < count; i++) {
        const p = place(kind, i, count);
        const e: Live = { id: next.current++, kind, x: p.x, y: p.y, dx: p.dx, rise: p.rise, size: p.size, v: new Animated.Value(0) };
        born.push(e);
        Animated.timing(e.v, { toValue: 1, duration: kind === 'sparkle' || kind === 'star' ? 900 : 1500, delay: p.delay, easing: Easing.out(Easing.quad), useNativeDriver: ND }).start(() => {
          if (mounted.current) setLive((all) => all.filter((x) => x.id !== e.id));
        });
      }
      setLive((all) => [...all, ...born].slice(-16));
    },
  }));

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      {live.map((e) => {
        const px = e.size * k;
        const pop = e.kind === 'sparkle' || e.kind === 'star' || e.kind === 'exclaim';
        return (
          <Animated.View
            key={e.id}
            style={{
              position: 'absolute',
              left: e.x * k - px / 2,
              top: e.y * k - px / 2,
              width: px,
              height: px,
              opacity: e.v.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: e.v.interpolate({ inputRange: [0, 1], outputRange: [0, e.dx * k] }) },
                { translateY: e.v.interpolate({ inputRange: [0, 1], outputRange: [0, -e.rise * k] }) },
                { scale: e.v.interpolate({ inputRange: [0, 0.2, 0.65, 1], outputRange: pop ? [0.2, 1.25, 1, 0.6] : [0.4, 1.1, 1, 0.9] }) },
                { rotate: e.v.interpolate({ inputRange: [0, 1], outputRange: pop ? ['0deg', '70deg'] : ['-8deg', '8deg'] }) },
              ],
            }}
          >
            <Icon kind={e.kind} px={px} />
          </Animated.View>
        );
      })}
    </View>
  );
});

/** Three dots rising from the head while the character thinks. */
export function ThoughtDots({ k, color }: { k: number; color: string }) {
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const loops = dots.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 220),
          Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: ND }),
          Animated.timing(v, { toValue: 0, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: ND }),
          Animated.delay((2 - i) * 220 + 200),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  const spots = [
    { x: 147, y: 24, r: 2.4 },
    { x: 155, y: 16, r: 3.4 },
    { x: 165, y: 8, r: 4.6 },
  ];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      {spots.map((s, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: (s.x - s.r) * k,
            top: (s.y - s.r) * k,
            width: s.r * 2 * k,
            height: s.r * 2 * k,
            borderRadius: s.r * k,
            backgroundColor: color,
            opacity: dots[i].interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
            transform: [{ scale: dots[i].interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.15] }) }],
          }}
        />
      ))}
    </View>
  );
}
