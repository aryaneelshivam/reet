import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, Text, View } from 'react-native';
import type { TalkPhase } from '../lib/voice/useConversation';
import { Icon } from './icons';
import { useTheme } from './theme';
import { feedback, PulseRing, Tap } from './ui';

const ND = Platform.OS !== 'web';
/** how far up (px) you slide while holding to lock into hands-free */
const LOCK_AT = 76;

/**
 * The talk button.
 *  - Press and hold: it listens while you hold; let go to send.
 *  - While holding, slide up onto the lock: hands-free conversation (see ConversationBar).
 *  - A quick tap explains this in a little bubble.
 * Screen readers: activating it starts (or ends) a hands-free conversation.
 */
export function TalkButton({
  variant = 'bare',
  size = 48,
  color,
  disabled,
  onHoldStart,
  onHoldEnd,
  onHoldCancel,
  onLock,
}: {
  /** 'bare' = line icon (home); 'filled' = ink circle (chat) */
  variant?: 'bare' | 'filled';
  size?: number;
  color?: string;
  disabled?: boolean;
  onHoldStart: () => void;
  onHoldEnd: () => void;
  onHoldCancel: () => void;
  onLock: () => void;
}) {
  const t = useTheme();
  const drag = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const hintV = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hintTimer.current), []);

  const cb = useRef({ onHoldStart, onHoldEnd, onHoldCancel, onLock, disabled });
  cb.current = { onHoldStart, onHoldEnd, onHoldCancel, onLock, disabled };
  const g = useRef({ start: 0, locked: false }).current;

  const settle = () => {
    Animated.parallel([
      Animated.spring(press, { toValue: 0, useNativeDriver: ND, speed: 18, bounciness: 6 }),
      Animated.spring(drag, { toValue: 0, useNativeDriver: ND, speed: 18, bounciness: 8 }),
    ]).start();
    setHolding(false);
  };
  const showHint = () => {
    setHint(true);
    hintV.setValue(0);
    Animated.spring(hintV, { toValue: 1, useNativeDriver: ND, speed: 16, bounciness: 8 }).start();
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => Animated.timing(hintV, { toValue: 0, duration: 200, useNativeDriver: ND }).start(() => setHint(false)), 2800);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !cb.current.disabled,
      onMoveShouldSetPanResponder: () => false,
      // keep the gesture: sliding up must not turn into the screen's swipe-up
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        g.start = Date.now();
        g.locked = false;
        setHolding(true);
        setHint(false);
        drag.setValue(0);
        Animated.spring(press, { toValue: 1, useNativeDriver: ND, speed: 20, bounciness: 8 }).start();
        feedback('medium');
        cb.current.onHoldStart();
      },
      onPanResponderMove: (_, s) => {
        if (g.locked) return;
        const dy = Math.max(-LOCK_AT - 14, Math.min(0, s.dy));
        drag.setValue(dy);
        if (dy <= -LOCK_AT) {
          g.locked = true;
          feedback('success');
          cb.current.onLock();
          settle();
        }
      },
      onPanResponderRelease: (_, s) => {
        if (g.locked) return;
        const quick = Date.now() - g.start < 280 && Math.abs(s.dy) < 8;
        settle();
        if (quick) {
          cb.current.onHoldCancel();
          showHint();
        } else cb.current.onHoldEnd();
      },
      onPanResponderTerminate: () => {
        if (g.locked) return;
        settle();
        cb.current.onHoldEnd();
      },
    }),
  ).current;

  const toLock = drag.interpolate({ inputRange: [-LOCK_AT, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const filled = variant === 'filled';
  const ink = color ?? t.text;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* the lock rail rises while you hold */}
      {holding ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: size + 8,
            width: 46,
            height: LOCK_AT + 28,
            borderRadius: 23,
            backgroundColor: t.card,
            borderWidth: 1,
            borderColor: t.border,
            alignItems: 'center',
            paddingTop: 11,
            gap: 4,
            opacity: press,
            transform: [{ translateY: press.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
            shadowColor: '#000',
            shadowOpacity: 0.1,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 4,
          }}
        >
          <Animated.View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, opacity: toLock.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }), transform: [{ scale: toLock.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.15] }) }] }}>
            <Icon name="lock" color="#FFFFFF" size={17} strokeWidth={2.2} />
          </Animated.View>
          <Animated.View style={{ opacity: toLock.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
            <Icon name="chevronUp" color={t.sub} size={18} strokeWidth={2.4} />
          </Animated.View>
        </Animated.View>
      ) : null}

      {/* what a quick tap teaches */}
      {hint ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: size + 10,
            right: -4,
            width: 210,
            padding: 12,
            borderRadius: 16,
            backgroundColor: t.accent,
            opacity: hintV,
            transform: [{ translateY: hintV.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }, { scale: hintV.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) }],
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>Hold to talk</Text>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, lineHeight: 18 }}>Let go to send. Slide up to lock for a hands-free chat.</Text>
        </Animated.View>
      ) : null}

      <Animated.View
        {...responder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel="Talk"
        accessibilityHint="Hold to talk and let go to send. Slide up while holding for a hands-free conversation."
        accessibilityActions={[{ name: 'activate', label: 'Start a hands-free conversation' }]}
        onAccessibilityAction={() => cb.current.onLock()}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
          transform: [{ translateY: drag }, { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 1.32] }) }],
        }}
      >
        {filled ? <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: t.accent }} /> : null}
        {holding ? <PulseRing color={t.pop} size={size} speed={900} /> : null}
        <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: t.pop, opacity: press }} />
        {/* in a View so that on web it stacks above the absolutely placed circles */}
        <View pointerEvents="none">
          <Icon name="mic" color={holding || filled ? '#FFFFFF' : ink} size={filled ? Math.round(size * 0.5) : 26} strokeWidth={filled ? 2.4 : 2.2} />
        </View>
      </Animated.View>
    </View>
  );
}

/** Five bars that follow the microphone while listening and bob along while it talks. */
function LevelBars({ level, mode }: { level: number; mode: 'listen' | 'talk' | 'rest' }) {
  const bars = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0.2))).current;
  const shape = [0.55, 0.85, 1, 0.75, 0.5];
  useEffect(() => {
    if (mode === 'listen') {
      Animated.parallel(bars.map((b, i) => Animated.timing(b, { toValue: Math.max(0.15, Math.min(1, (0.15 + level) * shape[i] * (0.8 + Math.random() * 0.4))), duration: 110, useNativeDriver: ND }))).start();
    } else if (mode === 'rest') {
      Animated.parallel(bars.map((b) => Animated.timing(b, { toValue: 0.15, duration: 200, useNativeDriver: ND }))).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, mode]);
  useEffect(() => {
    if (mode !== 'talk') return;
    const id = setInterval(() => {
      Animated.parallel(bars.map((b, i) => Animated.timing(b, { toValue: 0.25 + Math.random() * 0.75 * shape[i], duration: 150, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }))).start();
    }, 160);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, height: 26 }}>
      {bars.map((b, i) => (
        <Animated.View key={i} style={{ width: 4, height: 26, borderRadius: 2, backgroundColor: '#FFFFFF', transform: [{ scaleY: b }] }} />
      ))}
    </View>
  );
}

/**
 * Shown instead of the usual controls while a hands-free conversation is locked on: what is
 * happening right now, a live level meter, and End. Tap the bar to say "I'm done talking" or
 * to cut a reply short.
 */
export function ConversationBar({ phase, level, busy, talking, name, onTap, onEnd }: { phase: TalkPhase; level: number; busy: boolean; talking: boolean; name: string; onTap: () => void; onEnd: () => void }) {
  const t = useTheme();
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, useNativeDriver: ND, speed: 14, bounciness: 8 }).start();
  }, [enter]);
  const listening = phase === 'listening';
  const status = listening ? 'Listening…' : phase === 'transcribing' ? 'Got it…' : busy ? 'Thinking…' : talking ? `${name} is talking` : 'One moment…';
  const sub = listening ? 'Pause when you’re done, or tap here' : talking ? 'Tap to interrupt' : 'Hands-free is on';
  return (
    <Animated.View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        height: 66,
        borderRadius: 33,
        paddingLeft: 10,
        paddingRight: 9,
        backgroundColor: t.accent,
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
      }}
    >
      <Tap
        onPress={onTap}
        haptic="light"
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={talking ? 'Interrupt' : listening ? 'I’m done talking' : status}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
          {listening ? <PulseRing color={t.pop} size={46} /> : null}
          <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? t.pop : 'rgba(255,255,255,0.14)' }}>
            <Icon name={listening ? 'mic' : 'lock'} color="#FFFFFF" size={21} strokeWidth={2.3} />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
            {status}
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12 }} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <LevelBars level={level} mode={listening ? 'listen' : talking ? 'talk' : 'rest'} />
      </Tap>
      <Tap
        onPress={onEnd}
        haptic="medium"
        scaleTo={0.88}
        accessibilityRole="button"
        accessibilityLabel="End hands-free conversation"
        style={{ height: 46, paddingHorizontal: 16, borderRadius: 23, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <Icon name="close" color={t.accent} size={17} strokeWidth={2.8} />
        <Text style={{ color: t.accent, fontSize: 15, fontWeight: '700' }}>End</Text>
      </Tap>
    </Animated.View>
  );
}

/** While you hold to talk: what's happening, and how to finish. */
export function HoldStatus({ phase }: { phase: TalkPhase }) {
  const t = useTheme();
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, useNativeDriver: ND, speed: 18, bounciness: 8 }).start();
  }, [enter]);
  const text = phase === 'listening' ? 'Listening · let go to send' : phase === 'transcribing' ? 'Got it…' : 'One moment…';
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: t.card,
        borderWidth: 1,
        borderColor: t.border,
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
        {phase === 'listening' ? <PulseRing color={t.pop} size={8} speed={900} /> : null}
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: phase === 'listening' ? t.pop : t.faint }} />
      </View>
      <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }}>{text}</Text>
    </Animated.View>
  );
}
