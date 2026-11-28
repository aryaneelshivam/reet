import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Animated, Easing, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearMemoryToast, getMemoryToast, subscribeMemoryToast } from '../lib/learned';
import { Burst } from './onboarding/kit';
import { useTheme } from './theme';
import { feedback } from './ui';

const ND = Platform.OS !== 'web';

/**
 * The companion's memory, updating: a small pill at the top. "Remembering…" while a message is
 * still being worked out, then a little sparkle and what was saved ("A new memory added",
 * "Met someone new · Priya"). Subtle on purpose: no sound, a soft tick, gone in a couple of seconds.
 * Mount once, at the root.
 */
export function MemoryToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSyncExternalStore(subscribeMemoryToast, getMemoryToast, getMemoryToast);
  const show = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const dots = useRef(new Animated.Value(0)).current;

  // in and out
  useEffect(() => {
    if (!s) return;
    Animated.spring(show, { toValue: 1, useNativeDriver: ND, speed: 14, bounciness: 7 }).start();
    if (s.phase !== 'saved') return;
    feedback('light');
    pop.setValue(0.86);
    Animated.spring(pop, { toValue: 1, useNativeDriver: ND, speed: 12, bounciness: 14 }).start();
    const out = setTimeout(() => {
      Animated.timing(show, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: ND }).start(({ finished }) => finished && clearMemoryToast());
    }, 2600);
    return () => clearTimeout(out);
  }, [s?.key, s?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // the "thinking" dots while noticing
  useEffect(() => {
    if (s?.phase !== 'noticing') return;
    const loop = Animated.loop(Animated.timing(dots, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: ND }));
    loop.start();
    return () => loop.stop();
  }, [s?.phase, dots]);

  if (!s) return null;
  const saved = s.phase === 'saved' ? s : null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 58, left: 0, right: 0, alignItems: 'center', zIndex: 50 }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityLabel={saved ? `${saved.title}${saved.detail ? `, ${saved.detail}` : ''}` : 'Remembering'}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          maxWidth: 340,
          paddingLeft: 6,
          paddingRight: 16,
          paddingVertical: 6,
          borderRadius: 999,
          backgroundColor: t.card,
          borderWidth: 1,
          borderColor: t.border,
          shadowColor: '#000',
          shadowOpacity: 0.1,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 5,
          opacity: show,
          transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }, { scale: Animated.multiply(pop, show.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] })) }],
        }}
      >
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFE8EE', alignItems: 'center', justifyContent: 'center' }}>
          {saved ? (
            <>
              <Text style={{ fontSize: 16 }}>{saved.emoji}</Text>
              <Burst fire={saved.key} count={10} spread={34} />
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {[0, 1, 2].map((i) => (
                <Animated.View
                  key={i}
                  style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: t.pop, opacity: dots.interpolate({ inputRange: [0, (i + 1) / 4, (i + 2) / 4, 1], outputRange: [0.25, 1, 0.25, 0.25], extrapolate: 'clamp' }) }}
                />
              ))}
            </View>
          )}
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: t.text, fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
            {saved ? saved.title : 'Remembering…'}
          </Text>
          {saved?.detail ? (
            <Text style={{ color: t.sub, fontSize: 12 }} numberOfLines={1}>
              {saved.detail}
            </Text>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}
