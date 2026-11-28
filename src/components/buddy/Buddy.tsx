import * as Haptics from 'expo-haptics';
import { useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { CharacterView, Expression } from '../../lib/types';
import { useTheme } from '../theme';
import type { Avatar } from './avatar';
import { Emotes, ThoughtDots, type EmotesHandle } from './Emotes';
import {
  ArmArt,
  BackArt,
  BodyArt,
  BraidShape,
  ClothTailShape,
  DrapeShape,
  EarringShape,
  FaceArt,
  HairFrontArt,
  HEAD_T,
  HeadBase,
  PagriTailShape,
  PIVOT,
  rigOf,
  Shadow,
  shoulderOf,
  TailShape,
  TikkaShape,
  type Face,
  type Piece,
} from './parts';

const ND = Platform.OS !== 'web';
const VB = 240;
/**
 * Close-up camera: how much bigger the head-and-neck view is than the full body, and which
 * point (viewBox units) it centres on. Layers are drawn at close-up resolution and scaled
 * down for the full view, so the close-up stays sharp on native too.
 */
const ZOOM = 2;
const FOCUS_Y = 62;
/** the middle of the face, in body coordinates: what "looking at you" aims from */
const FACE_C = { x: 120, y: 60 };

/** One-off reactions. Taps and strokes trigger some by themselves; the app can send any via `react`. */
export type ReactionKind =
  | 'wave'
  | 'pat'
  | 'boop'
  | 'poke'
  | 'tickle'
  | 'cheer'
  | 'nod'
  | 'shake'
  | 'surprise'
  | 'love'
  | 'sparkle'
  | 'comfort'
  | 'dizzy'
  | 'preen'
  | 'yawn';
export interface Reaction {
  kind: ReactionKind;
  /** change it (e.g. Date.now()) to play the same reaction again */
  key: number;
}

export interface BuddyProps {
  avatar: Avatar;
  expression?: Expression;
  talking?: boolean;
  /** 0..1 mic level; > 0 means the user is speaking. */
  listening?: number;
  size?: number;
  /** 'full' = whole body; 'close' = head and neck. Changes animate as a camera zoom. */
  view?: CharacterView;
  /** colour behind the character, for the close-up's fade; defaults to the screen background */
  backdrop?: string;
  react?: Reaction;
  /**
   * 'lively' (default): idle habits, emotes and eyes that follow your pointer or finger.
   * 'calm': just breathing, blinking and reactions to touch (small previews).
   */
  idle?: 'lively' | 'calm';
  onPress?: () => void;
  onLongPress?: () => void;
  /** the finger lifted after a long press (hold-to-talk) */
  onLongPressEnd?: () => void;
  /** while talking: how loud the voice is right now (0..1), so the mouth follows it; null = mime */
  lipSync?: () => number | null;
}

type Bits = Partial<Omit<Face, 'blink'>>;
const BASE: Record<Expression, Omit<Face, 'blink' | 'gaze' | 'pupil'> & { gaze?: Face['gaze']; pupil?: number }> = {
  neutral: { eyes: 'open', lids: 'none', brows: 'normal', mouth: 'smile', blush: false },
  happy: { eyes: 'open', lids: 'none', brows: 'raised', mouth: 'grin', blush: true, pupil: 1.06 },
  love: { eyes: 'happy', lids: 'none', brows: 'raised', mouth: 'love', blush: true },
  sad: { eyes: 'open', lids: 'sad', brows: 'worried', mouth: 'frown', blush: false, gaze: { x: 0, y: 3 } },
  surprised: { eyes: 'wide', lids: 'none', brows: 'high', mouth: 'o', blush: false },
  sleepy: { eyes: 'open', lids: 'sleepy', brows: 'flat', mouth: 'small', blush: false, gaze: { x: 0, y: 3 } },
  thinking: { eyes: 'open', lids: 'none', brows: 'thinking', mouth: 'flat', blush: false, gaze: { x: 4, y: -5 } },
  concerned: { eyes: 'open', lids: 'none', brows: 'worried', mouth: 'wobble', blush: false, gaze: { x: 0, y: -1 }, pupil: 1.1 },
};
const TALK: Face['mouth'][] = ['talk1', 'talk2', 'talk1', 'talk3', 'talk2', 'small', 'talk1', 'talk2', 'talk3', 'talk1', 'small'];
const BLINKABLE: Face['eyes'][] = ['open', 'wide', 'wink'];

const buzz = (k: 'light' | 'medium' | 'success') => {
  if (Platform.OS === 'web') return;
  if (k === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(k === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * A flat 2D person, alive: it breathes, sways (hair lagging a beat behind), blinks with real
 * eyelids, makes tiny eye movements, glances around and has idle habits (looking about,
 * humming, shifting its weight, yawning when sleepy). It lip-syncs and gestures while talking,
 * leans in and nods while listening, and its eyes follow your pointer (web) or finger.
 *
 * Touch: tap the head for a pat, the face for a boop, the body for a poke, the legs for a
 * tickle; stroke the head to pet it; tap a lot and it gets dizzy; hold to talk. Feet stay on
 * the ground throughout.
 *
 * Each layer is its own <Svg> inside an Animated.View, so motion runs on the native driver
 * and only the face redraws (blinks, glances, mouth shapes).
 */
export function Buddy({ avatar, expression = 'neutral', talking = false, listening, size = 220, view = 'full', backdrop: backdropProp, react, idle = 'lively', onPress, onLongPress, onLongPressEnd, lipSync }: BuddyProps) {
  const theme = useTheme();
  const backdrop = backdropProp ?? theme.bg;
  const fadeId = `fade${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isListening = listening !== undefined && listening > 0;
  // Layers are drawn at S×S (close-up resolution); k = px per viewBox unit at that size.
  const S = size * ZOOM;
  const k = S / VB;
  const lively = idle === 'lively';

  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);
    return () => sub?.remove?.();
  }, []);

  // ---------------------------------------------------------------- animated values
  const v = useRef({
    breath: new Animated.Value(0),
    sway: new Animated.Value(0),
    hair: new Animated.Value(0),
    tilt: new Animated.Value(0),
    droop: new Animated.Value(0),
    nod: new Animated.Value(0),
    pop: new Animated.Value(1),
    lean: new Animated.Value(0),
    squash: new Animated.Value(1),
    turn: new Animated.Value(0),
    arm: new Animated.Value(0),
    zoom: new Animated.Value(view === 'close' ? 1 : 0),
  }).current;
  const spring = (val: Animated.Value, toValue: number, o: Partial<Animated.SpringAnimationConfig> = {}) => Animated.spring(val, { toValue, useNativeDriver: ND, speed: 14, bounciness: 9, ...o });
  const tween = (val: Animated.Value, toValue: number, duration: number, easing = Easing.inOut(Easing.quad)) => Animated.timing(val, { toValue, duration, easing, useNativeDriver: ND });

  // timers that must not outlive the component
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>()).current;
  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
    return t;
  };
  useEffect(() => () => timers.forEach(clearTimeout), [timers]);

  const sleepy = expression === 'sleepy' && !isListening;
  useEffect(() => {
    const half = sleepy ? 2600 : 1700;
    const loop = Animated.loop(Animated.sequence([tween(v.breath, 1, half, Easing.inOut(Easing.sin)), tween(v.breath, 0, half, Easing.inOut(Easing.sin))]));
    loop.start();
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepy]);

  // head sway, and the hair following a beat behind it
  useEffect(() => {
    const swing = (val: Animated.Value) => Animated.loop(Animated.sequence([tween(val, 1, 4200, Easing.inOut(Easing.sin)), tween(val, 0, 4200, Easing.inOut(Easing.sin))]));
    const head = swing(v.sway);
    const hair = swing(v.hair);
    head.start();
    const t = setTimeout(() => hair.start(), 650);
    return () => {
      clearTimeout(t);
      head.stop();
      hair.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    tween(v.zoom, view === 'close' ? 1 : 0, 480, Easing.inOut(Easing.cubic)).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const tiltTo = isListening ? 6 : expression === 'sleepy' ? 7 : expression === 'thinking' ? -5 : expression === 'sad' || expression === 'concerned' ? 3 : 0;
  const droopTo = isListening ? 0 : expression === 'sad' ? 3 : expression === 'sleepy' ? 2 : 0;
  const tiltRef = useRef(tiltTo);
  tiltRef.current = tiltTo;
  useEffect(() => {
    Animated.parallel([spring(v.tilt, tiltTo, { speed: 8, bounciness: 8 }), tween(v.droop, droopTo * k, 420, Easing.out(Easing.cubic)), spring(v.pop, isListening ? 1.03 : 1, { speed: 10, bounciness: 6 })]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiltTo, droopTo, k, isListening]);

  // ---------------------------------------------------------------- secondary motion (physics)
  // Loose parts (hair, ponytail, plaits, earrings, the pagri's tail, maang tikka, hijab drape and the
  // dupatta, pallu or angavastram) hang
  // on springs that chase whatever they're attached to: they trail behind, overshoot and settle,
  // so every move of the head or body ripples through them. Each follower is a real damped
  // spring (stiffness / damping / mass) tracking an animated value, running on the native driver.
  const ph = useRef({
    head: new Animated.Value(0), // the head's angle (deg)
    head2: new Animated.Value(0), // a second link chasing the first (braid tips)
    turn: new Animated.Value(0), // the face turning to look at things
    y: new Animated.Value(0), // the head bobbing (px)
    squash: new Animated.Value(1),
    pop: new Animated.Value(1),
    lean: new Animated.Value(0), // the body leaning (deg)
  }).current;
  const drivers = useMemo(
    () => ({
      headAngle: Animated.add(Animated.add(v.tilt, v.lean), v.sway.interpolate({ inputRange: [0, 1], outputRange: [-1.5, 1.5] })),
      headY: Animated.add(v.nod, v.droop),
    }),
    [v],
  );
  useEffect(() => {
    if (reduceMotion) return;
    const follow = (val: Animated.Value, target: unknown, stiffness: number, damping: number) =>
      Animated.spring(val, { toValue: target as Animated.Value, stiffness, damping, mass: 1, useNativeDriver: ND });
    const springs = [
      follow(ph.head, drivers.headAngle, 90, 7),
      follow(ph.head2, ph.head, 55, 5.5),
      follow(ph.turn, v.turn, 70, 9),
      follow(ph.y, drivers.headY, 150, 8),
      follow(ph.squash, v.squash, 170, 6),
      follow(ph.pop, v.pop, 170, 6),
      follow(ph.lean, v.lean, 80, 6),
    ];
    springs.forEach((a) => a.start());
    return () => springs.forEach((a) => a.stop());
  }, [reduceMotion, drivers, ph, v]);

  // ---------------------------------------------------------------- face state
  const [blink, setBlink] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const frames = [0.5, 1, 0.5, 0];
    const blinkOnce = (then: () => void) => {
      let i = 0;
      const step = () => {
        setBlink(frames[i]);
        i += 1;
        t = i < frames.length ? setTimeout(step, i === 2 ? 70 : 40) : setTimeout(then, 0);
      };
      step();
    };
    const schedule = () => {
      t = setTimeout(() => blinkOnce(() => (Math.random() < 0.2 ? (t = setTimeout(() => blinkOnce(schedule), 150)) : schedule())), 2300 + Math.random() * 3400);
    };
    schedule();
    return () => clearTimeout(t);
  }, []);

  // idle glances plus tiny eye movements in between
  const [look, setLook] = useState({ x: 0, y: 0 });
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      t = setTimeout(
        () => {
          setLook((p) => {
            if (Math.random() < 0.3) return Math.random() < 0.4 ? { x: 0, y: 0 } : { x: Math.round((Math.random() * 2 - 1) * 7) / 2, y: Math.round((Math.random() * 2 - 1) * 4) / 2 };
            return { x: Math.max(-4, Math.min(4, p.x + (Math.random() < 0.5 ? -0.5 : 0.5))), y: p.y };
          });
          step();
        },
        700 + Math.random() * 900,
      );
    };
    step();
    return () => clearTimeout(t);
  }, []);

  // talking mouth: follows the real voice when it can be heard (lipSync), else mimes speech
  const [frame, setFrame] = useState(0);
  const [voiced, setVoiced] = useState<Face['mouth'] | null>(null);
  const lipSyncRef = useRef(lipSync);
  lipSyncRef.current = lipSync;
  useEffect(() => {
    if (!talking) return;
    let i = 0;
    let mimedAt = 0;
    const id = setInterval(() => {
      const lv = lipSyncRef.current?.() ?? null;
      if (lv != null) return setVoiced(lv < 0.12 ? 'small' : lv < 0.35 ? 'talk1' : lv < 0.62 ? 'talk3' : 'talk2');
      setVoiced(null);
      if (Date.now() - mimedAt < 110) return;
      mimedAt = Date.now();
      i += Math.random() < 0.25 ? 2 : 1;
      setFrame(i);
    }, 70);
    return () => {
      clearInterval(id);
      setVoiced(null);
    };
  }, [talking]);

  // a reaction's face, for a while
  const [act, setAct] = useState<Bits | null>(null);
  const actTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showFace = (bits: Bits, ms: number) => {
    clearTimeout(actTimer.current);
    setAct(bits);
    actTimer.current = later(() => setAct(null), ms);
  };
  const busyUntil = useRef(0);

  // ---------------------------------------------------------------- looking at things
  const [aimGaze, setAimGaze] = useState<{ x: number; y: number } | null>(null);
  const aimAt = useRef<number>(0);
  const turnGoal = useRef(0);
  const turnTo = (x: number, o: Partial<Animated.SpringAnimationConfig> = {}) => {
    if (Math.abs(x - turnGoal.current) < 0.06) return;
    turnGoal.current = x;
    spring(v.turn, x, { speed: 12, bounciness: 4, ...o }).start();
  };
  /** look towards a point given in this box's pixels */
  const lookAtPx = (lx: number, ly: number) => {
    const kf = size / VB;
    const kc = (size * ZOOM) / VB;
    const c = view === 'close' ? { x: size / 2 + (FACE_C.x - 120) * kc, y: size / 2 + (FACE_C.y - FOCUS_Y) * kc } : { x: FACE_C.x * kf, y: FACE_C.y * kf };
    const reach = Math.max(150, size * 0.7);
    const tx = clamp1((lx - c.x) / reach);
    const ty = clamp1((ly - c.y) / reach);
    aimAt.current = Date.now();
    const g = { x: Math.round(tx * 8) / 2, y: Math.round(ty * 7) / 2 };
    setAimGaze((p) => (p && p.x === g.x && p.y === g.y ? p : g));
    turnTo(Math.round(tx * 10) / 12);
  };
  // stop following when the pointer has been still for a while
  useEffect(() => {
    if (!lively) return;
    const id = setInterval(() => {
      if (aimAt.current && Date.now() - aimAt.current > 1800) {
        aimAt.current = 0;
        setAimGaze(null);
        turnTo(0, { speed: 6 });
      }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lively]);

  // web: eyes follow the mouse anywhere on the page
  const hostRef = useRef<ComponentRef<typeof View>>(null);
  const lookRef = useRef(lookAtPx);
  lookRef.current = lookAtPx;
  useEffect(() => {
    if (Platform.OS !== 'web' || !lively || reduceMotion || typeof window === 'undefined') return;
    let raf = 0;
    let last: PointerEvent | null = null;
    const onMove = (e: PointerEvent) => {
      last = e;
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = hostRef.current as unknown as HTMLElement | null;
        if (!el || !last || typeof el.getBoundingClientRect !== 'function') return;
        const r = el.getBoundingClientRect();
        if (!r.width) return;
        lookRef.current(last.clientX - r.left, last.clientY - r.top);
      });
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [lively, reduceMotion]);

  // ---------------------------------------------------------------- reactions
  const emotes = useRef<EmotesHandle>(null);
  const emote: EmotesHandle['spawn'] = (kind, count) => {
    if (!reduceMotion) emotes.current?.spawn(kind, count);
  };
  const waveArm = () => {
    v.arm.stopAnimation();
    const to = (x: number, d: number) => tween(v.arm, x, d);
    Animated.sequence([to(1, 260), to(0.8, 170), to(1, 170), to(0.8, 170), to(1, 170), to(0, 320)]).start();
  };
  const bump = (val: Animated.Value, peak: number, rest: number, o: Partial<Animated.SpringAnimationConfig> = {}) => {
    val.stopAnimation();
    Animated.sequence([tween(val, peak, 110, Easing.out(Easing.quad)), spring(val, rest, { speed: 12, bounciness: 12, ...o })]).start();
  };
  const wobble = (val: Animated.Value, amp: number, times: number, rest: number, ms = 90) => {
    val.stopAnimation();
    const seq: Animated.CompositeAnimation[] = [];
    for (let i = 0; i < times; i++) seq.push(tween(val, rest + (i % 2 ? -amp : amp) * (1 - i / (times + 1)), ms));
    seq.push(spring(val, rest));
    Animated.sequence(seq).start();
  };

  const run = (kind: ReactionKind) => {
    busyUntil.current = Date.now() + 1600;
    const calmOnly = reduceMotion;
    switch (kind) {
      case 'wave':
        showFace({ eyes: 'happy', mouth: 'grin', blush: true, brows: 'raised' }, 1500);
        if (!calmOnly) {
          bump(v.lean, -2, 0);
          waveArm();
        }
        buzz('light');
        break;
      case 'pat':
        showFace({ eyes: 'happy', mouth: 'love', blush: true, brows: 'raised' }, 1400);
        if (!calmOnly) {
          bump(v.tilt, tiltRef.current + 7, tiltRef.current, { bounciness: 6 });
          bump(v.squash, 0.96, 1);
        }
        emote('heart', 2);
        buzz('light');
        break;
      case 'boop':
        showFace({ eyes: 'wink', mouth: 'tongue', brows: 'raised', blush: true }, 1100);
        if (!calmOnly) bump(v.pop, 0.92, 1, { bounciness: 16 });
        emote('sparkle', 1);
        buzz('light');
        break;
      case 'poke':
        showFace({ eyes: 'wide', mouth: 'o', brows: 'high', pupil: 0.8 }, 320);
        later(() => showFace({ eyes: 'happy', mouth: 'grin', blush: true, brows: 'raised' }, 900), 320);
        if (!calmOnly) bump(v.squash, 0.9, 1, { bounciness: 15 });
        emote('exclaim');
        buzz('medium');
        break;
      case 'tickle':
        showFace({ eyes: 'happy', mouth: 'grin', blush: true, brows: 'raised' }, 1300);
        if (!calmOnly) wobble(v.lean, 3, 6, 0, 80);
        emote('note', 2);
        buzz('light');
        break;
      case 'cheer':
        showFace({ eyes: 'stars', mouth: 'grin', blush: true, brows: 'high' }, 1700);
        if (!calmOnly) {
          v.arm.stopAnimation();
          Animated.sequence([tween(v.arm, 1.12, 200, Easing.out(Easing.back(2))), Animated.delay(450), tween(v.arm, 0, 380)]).start();
          bump(v.squash, 1.06, 1, { bounciness: 12 });
        }
        emote('sparkle', 5);
        buzz('success');
        break;
      case 'nod':
        showFace({ mouth: 'smile', brows: 'raised' }, 800);
        if (!calmOnly) Animated.sequence([tween(v.nod, 3.2 * k, 130), tween(v.nod, 0, 160), tween(v.nod, 2.2 * k, 120), tween(v.nod, 0, 170)]).start();
        break;
      case 'shake':
        showFace({ brows: 'worried', mouth: 'wobble' }, 900);
        if (!calmOnly) Animated.sequence([tween(v.turn, -0.7, 120), tween(v.turn, 0.7, 180), tween(v.turn, -0.45, 160), tween(v.turn, 0, 140)]).start(() => (turnGoal.current = 0));
        break;
      case 'surprise':
        showFace({ eyes: 'wide', brows: 'high', mouth: 'o', pupil: 0.8 }, 900);
        if (!calmOnly) {
          bump(v.squash, 1.06, 1);
          bump(v.pop, 1.05, 1);
        }
        emote('exclaim');
        buzz('light');
        break;
      case 'love':
        showFace({ eyes: 'hearts', mouth: 'love', blush: true, brows: 'raised' }, 1700);
        if (!calmOnly) {
          bump(v.pop, 1.07, 1);
          bump(v.tilt, tiltRef.current + 5, tiltRef.current, { bounciness: 5 });
        }
        emote('heart', 4);
        buzz('light');
        break;
      case 'sparkle':
        showFace({ eyes: 'happy', mouth: 'grin', blush: true, brows: 'raised' }, 1200);
        if (!calmOnly) bump(v.squash, 1.04, 1);
        emote('sparkle', 6);
        buzz('light');
        break;
      case 'comfort':
        showFace({ eyes: 'open', brows: 'worried', mouth: 'small', pupil: 1.18, blush: true }, 2200);
        if (!calmOnly) {
          spring(v.pop, 1.05, { speed: 6, bounciness: 4 }).start();
          later(() => spring(v.pop, 1, { speed: 6, bounciness: 4 }).start(), 1800);
          bump(v.tilt, tiltRef.current + 5, tiltRef.current, { speed: 4, bounciness: 2 });
        }
        emote('heart', 1);
        break;
      case 'dizzy':
        showFace({ eyes: 'dizzy', mouth: 'wobble', brows: 'worried' }, 2000);
        if (!calmOnly) {
          wobble(v.tilt, 7, 8, tiltRef.current, 120);
          wobble(v.turn, 0.5, 6, 0, 150);
        }
        emote('star', 3);
        buzz('medium');
        break;
      case 'preen':
        showFace({ eyes: 'happy', mouth: 'smile', blush: true, brows: 'raised' }, 800);
        if (!calmOnly) bump(v.pop, 1.05, 1);
        emote('sparkle', 2);
        break;
      case 'yawn':
        showFace({ eyes: 'closed', mouth: 'yawn', brows: 'flat' }, 1500);
        if (!calmOnly) Animated.sequence([tween(v.squash, 1.04, 700), tween(v.squash, 1, 650)]).start();
        emote('z', 1);
        break;
    }
  };
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (react) runRef.current(react.kind);
  }, [react?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // a small pop whenever the mood changes, with a matching emote
  const prevExpr = useRef(expression);
  useEffect(() => {
    if (prevExpr.current === expression) return;
    prevExpr.current = expression;
    if (reduceMotion) return;
    bump(v.pop, 1.035, 1, { bounciness: 10 });
    if (!lively) return;
    if (expression === 'love') emote('heart', 2);
    else if (expression === 'happy') emote('sparkle', 1);
    else if (expression === 'surprised') emote('exclaim');
    else if (expression === 'concerned') emote('drop');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expression]);

  // sleepy: z's drift up now and then
  useEffect(() => {
    if (!sleepy || !lively || reduceMotion) return;
    const id = setInterval(() => emote('z', 1), 2600);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepy, lively, reduceMotion]);

  // listening: lean in and nod along when the voice gets louder
  const lastNod = useRef(0);
  useEffect(() => {
    if (!isListening || reduceMotion || (listening ?? 0) < 0.45) return;
    const now = Date.now();
    if (now - lastNod.current < 1500) return;
    lastNod.current = now;
    Animated.sequence([tween(v.nod, 2.4 * k, 140), tween(v.nod, 0, 200)]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening]);

  // talking: brow flashes, small nods and hand gestures
  useEffect(() => {
    if (!talking || reduceMotion) return;
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      t = setTimeout(
        () => {
          const r = Math.random();
          if (r < 0.35) showFace({ brows: 'raised' }, 450);
          else if (r < 0.7) Animated.sequence([tween(v.nod, 1.8 * k, 140), tween(v.nod, 0, 180)]).start();
          else if (lively) Animated.sequence([tween(v.arm, 0.22, 260), Animated.delay(250), tween(v.arm, 0, 320)]).start();
          step();
        },
        1500 + Math.random() * 1700,
      );
    };
    step();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talking, reduceMotion, lively]);

  // idle habits
  useEffect(() => {
    if (!lively || reduceMotion) return;
    let t: ReturnType<typeof setTimeout>;
    const lookAround = () => {
      const lr = Math.random() < 0.5 ? -1 : 1;
      Animated.sequence([tween(v.turn, 0.85 * lr, 520), Animated.delay(650), tween(v.turn, -0.85 * lr, 760), Animated.delay(520), tween(v.turn, 0, 520)]).start(() => (turnGoal.current = 0));
      setLook({ x: 3.5 * lr, y: 0 });
      later(() => setLook({ x: -3.5 * lr, y: 0 }), 1200);
      later(() => setLook({ x: 0, y: 0 }), 2500);
    };
    const step = () => {
      t = setTimeout(
        () => {
          const quiet = talking || isListening || Date.now() < busyUntil.current || aimAt.current !== 0;
          if (!quiet) {
            const r = Math.random();
            if (expression === 'sleepy') {
              if (r < 0.6) runRef.current('yawn');
            } else if (expression === 'sad') {
              showFace({ eyes: 'closed' }, 700);
              Animated.sequence([tween(v.squash, 0.97, 900), tween(v.squash, 1, 900)]).start();
            } else if (expression === 'thinking') {
              lookAround();
            } else if (r < 0.32) lookAround();
            else if (r < 0.5) {
              // glance at you and smile
              turnTo(0);
              setLook({ x: 0, y: 0 });
              showFace({ mouth: 'smile', brows: 'raised', pupil: 1.12 }, 1100);
            } else if (r < 0.66) {
              // hum a little tune
              showFace({ eyes: 'happy', mouth: 'small', blush: true }, 1800);
              wobble(v.tilt, 3, 4, tiltRef.current, 380);
              emote('note', 2);
            } else if (r < 0.84) {
              // shift weight
              const s = Math.random() < 0.5 ? -1 : 1;
              Animated.sequence([tween(v.lean, 2.2 * s, 900), Animated.delay(1400), tween(v.lean, 0, 900)]).start();
            } else {
              // a stretch
              showFace({ eyes: 'closed', mouth: 'o' }, 900);
              Animated.sequence([tween(v.squash, 1.035, 600), tween(v.squash, 1, 700)]).start();
            }
          }
          step();
        },
        6500 + Math.random() * 7500,
      );
    };
    step();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lively, reduceMotion, expression, talking, isListening]);

  // ---------------------------------------------------------------- touch
  const props = useRef({ onPress, onLongPress, onLongPressEnd, view, size });
  props.current = { onPress, onLongPress, onLongPressEnd, view, size };
  const taps = useRef<number[]>([]);
  const toVB = (lx: number, ly: number) => {
    const p = props.current;
    if (p.view === 'close') {
      const kc = (p.size * ZOOM) / VB;
      return { x: 120 + (lx - p.size / 2) / kc, y: FOCUS_Y + (ly - p.size / 2) / kc };
    }
    const kf = p.size / VB;
    return { x: lx / kf, y: ly / kf };
  };
  const tapAt = (lx: number, ly: number) => {
    const p = toVB(lx, ly);
    const now = Date.now();
    taps.current = [...taps.current.filter((x) => now - x < 2500), now];
    if (taps.current.length >= 6) {
      taps.current = [];
      run('dizzy');
    } else if (p.x < 76 || p.x > 164) run('wave');
    else if (p.y < 40) run('pat');
    else if (p.y < 92) run('boop');
    else if (p.y < 160) run('poke');
    else run('tickle');
    props.current.onPress?.();
  };
  const stroke = useRef({ dist: 0 }).current;
  const pet = () => {
    showFace({ eyes: 'happy', mouth: 'love', blush: true, brows: 'raised' }, 900);
    emote('heart', 1);
    buzz('light');
    if (!reduceMotion) bump(v.tilt, tiltRef.current + 4, tiltRef.current, { bounciness: 4 });
  };
  const api = useRef({ tapAt, pet, lookAtPx, toVB });
  api.current = { tapAt, pet, lookAtPx, toVB };

  const g = useRef({ ox: 0, oy: 0, sx: 0, sy: 0, lastX: 0, moved: 0, long: false, timer: undefined as ReturnType<typeof setTimeout> | undefined }).current;
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => true,
      onPanResponderGrant: (e) => {
        const n = e.nativeEvent;
        g.ox = n.pageX - n.locationX;
        g.oy = n.pageY - n.locationY;
        g.sx = n.locationX;
        g.sy = n.locationY;
        g.lastX = n.locationX;
        g.moved = 0;
        g.long = false;
        stroke.dist = 0;
        api.current.lookAtPx(n.locationX, n.locationY);
        clearTimeout(g.timer);
        g.timer = setTimeout(() => {
          g.long = true;
          buzz('medium');
          props.current.onLongPress?.();
        }, 450);
      },
      onPanResponderMove: (_, s) => {
        const lx = s.moveX - g.ox;
        const ly = s.moveY - g.oy;
        g.moved = Math.max(g.moved, Math.hypot(s.dx, s.dy));
        if (g.moved > 10) clearTimeout(g.timer);
        api.current.lookAtPx(lx, ly);
        // stroking the head = petting
        if (api.current.toVB(lx, ly).y < 92) {
          stroke.dist += Math.abs(lx - g.lastX);
          if (stroke.dist > 70) {
            stroke.dist = 0;
            api.current.pet();
          }
        }
        g.lastX = lx;
      },
      onPanResponderRelease: () => {
        clearTimeout(g.timer);
        if (g.long) props.current.onLongPressEnd?.();
        else if (g.moved < 10) api.current.tapAt(g.sx, g.sy);
        g.long = false;
      },
      onPanResponderTerminate: () => {
        clearTimeout(g.timer);
        if (g.long) props.current.onLongPressEnd?.();
        g.long = false;
      },
    }),
  ).current;

  // ---------------------------------------------------------------- compose the face
  const base = BASE[expression];
  let f: Face = { ...base, gaze: base.gaze ?? look, pupil: base.pupil ?? 1, blink: 0 };
  if (isListening) f = { ...f, eyes: 'open', lids: 'none', brows: 'raised', mouth: 'small', blush: false, gaze: { x: 0, y: -1 }, pupil: 1.12 };
  if (aimGaze && !act?.gaze) f = { ...f, gaze: aimGaze };
  if (act) f = { ...f, ...act };
  if (talking && !act?.mouth) f.mouth = voiced ?? TALK[frame % TALK.length];
  if (BLINKABLE.includes(f.eyes) && f.lids !== 'sleepy') f.blink = blink;

  // ---------------------------------------------------------------- layers
  const layer = { position: 'absolute', left: 0, top: 0, width: S, height: S } as const;
  const svg = (children: ReactNode) => (
    <Svg width={S} height={S} viewBox={`0 0 ${VB} ${VB}`}>
      {children}
    </Svg>
  );
  const shoulder = shoulderOf(avatar);
  const rig = useMemo(() => rigOf(avatar), [avatar]);
  const physics = !reduceMotion;
  // Built once per size so re-renders (blinks, mouth shapes) don't rebuild the animation graph.
  const st = useMemo(() => {
    const at = (p: { x: number; y: number }) => `${p.x * k}px ${p.y * k}px`;
    const headT = [
      { translateY: Animated.add(Animated.add(v.breath.interpolate({ inputRange: [0, 1], outputRange: [0, -2.4 * k] }), v.droop), v.nod) },
      { rotate: v.sway.interpolate({ inputRange: [0, 1], outputRange: ['-1.5deg', '1.5deg'] }) },
      { rotate: v.tilt.interpolate({ inputRange: [-20, 20], outputRange: ['-20deg', '20deg'] }) },
      { scale: v.pop },
    ];
    // Subtractions interpolate like values; type them as values so the calls line up.
    type Node = Animated.Value;
    const diff = (a: Animated.Value, b: unknown) => Animated.subtract(a, b as Animated.Value) as unknown as Node;
    const turnBy = (val: Node, units: number) => ({ translateX: val.interpolate({ inputRange: [-1, 1], outputRange: [-units * k, units * k] }) });
    const squashX = (lo: number, hi: number) => v.squash.interpolate({ inputRange: [0.8, 1, 1.2], outputRange: [lo, 1, hi] });
    const neck = at(PIVOT.neck);

    // how far each loose part trails behind what it hangs from (zero when motion is reduced)
    const zero = new Animated.Value(0);
    const lagAngle = physics ? diff(ph.head, drivers.headAngle) : zero;
    const lagAngle2 = physics ? diff(ph.head2, ph.head) : zero;
    const lagY = physics ? diff(ph.y, drivers.headY) : zero;
    const lagSquash = physics ? diff(ph.squash, v.squash) : zero;
    const lagPop = physics ? diff(ph.pop, v.pop) : zero;
    const lagLean = physics ? diff(ph.lean, v.lean) : zero;
    const turnLag = physics ? ph.turn : v.turn;
    const rot = (node: Node, gain: number, max = 25) => ({ rotate: node.interpolate({ inputRange: [-max, max], outputRange: [`${-max * gain}deg`, `${max * gain}deg`], extrapolate: 'clamp' }) });
    const breeze = (deg: number) => ({ rotate: v.hair.interpolate({ inputRange: [0, 1], outputRange: [`${-deg}deg`, `${deg}deg`] }) });
    const bobY = (node: Node, gain: number) => ({ translateY: node.interpolate({ inputRange: [-20 * k, 20 * k], outputRange: [-20 * k * gain, 20 * k * gain], extrapolate: 'clamp' }) });
    const jiggle = (node: Node, gain: number, axis: 'scale' | 'scaleX' | 'scaleY' = 'scale') =>
      ({ [axis]: node.interpolate({ inputRange: [-0.3, 0.3], outputRange: [1 - 0.3 * gain, 1 + 0.3 * gain], extrapolate: 'clamp' }) }) as { scale: Animated.AnimatedInterpolation<number> };
    const curly = rig.curly ? [jiggle(lagSquash, 1.3, 'scaleY'), jiggle(lagSquash, -0.8, 'scaleX')] : [];

    return {
      camera: [{ translateY: v.zoom.interpolate({ inputRange: [0, 1], outputRange: [0, (VB / 2 - FOCUS_Y) * k] }) }, { scale: v.zoom.interpolate({ inputRange: [0, 1], outputRange: [1 / ZOOM, 1] }) }],
      shadow: { transformOrigin: at(PIVOT.feet), transform: [{ scaleX: squashX(1.16, 0.88) }] },
      figure: {
        transformOrigin: at(PIVOT.feet),
        transform: [{ rotate: v.lean.interpolate({ inputRange: [-20, 20], outputRange: ['-20deg', '20deg'] }) }, { scaleY: v.squash }, { scaleX: squashX(1.14, 0.88) }],
      },
      body: { transformOrigin: at(PIVOT.feet), transform: [{ scaleY: v.breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] }) }] },
      arm: { transformOrigin: at(shoulder), transform: [{ rotate: v.arm.interpolate({ inputRange: [-0.2, 1.2], outputRange: ['30deg', '-180deg'] }) }] },
      /** everything on the head rides in a container that moves like the head */
      head: { transformOrigin: neck, transform: headT },
      face: { transform: [turnBy(v.turn, 3.2)] },
      backHair: { transformOrigin: at(PIVOT.headTop), transform: [turnBy(turnLag, -1), rot(lagAngle, rig.backFlop), breeze(1.2 * rig.backFlop), ...curly] },
      hairFront: { transformOrigin: at({ x: 120, y: 55 }), transform: [turnBy(turnLag, 1.2), rot(lagAngle, 0.15), jiggle(lagPop, 0.7), ...(rig.curly ? [jiggle(lagSquash, 1, 'scaleY')] : [])] },
      tail: { transform: [turnBy(turnLag, -1.2), rot(lagAngle, 2.4), breeze(2.4)] },
      braid1: { transform: [rot(lagAngle, 1.5), breeze(1.3)] },
      braid2: { transform: [rot(lagAngle2, 2.2), breeze(0.9)] },
      drape: { transform: [rot(lagAngle, 0.45)] },
      earring: { transform: [bobY(lagY, 0.6), rot(lagAngle, 2.8), breeze(1.4)] },
      pagriTail: { transform: [turnBy(turnLag, -1.2), rot(lagAngle, 1.5), breeze(1.1)] },
      tikka: { transform: [bobY(lagY, 0.4), rot(lagAngle, 1.8)] },
      cloth: { transform: [rot(lagLean, 2.4), rot(lagAngle, 0.35), breeze(0.9), { translateY: lagSquash.interpolate({ inputRange: [-0.3, 0.3], outputRange: [6 * k, -6 * k], extrapolate: 'clamp' }) }] },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, shoulder.x, physics, rig.backFlop, rig.curly]);

  // where each loose part is drawn, and the point it swings from (or bends at)
  const frames = useMemo(() => {
    const frame = (p?: Piece, pivot = p?.pivot) =>
      p && pivot
        ? {
            position: 'absolute' as const,
            left: p.box.x * k,
            top: p.box.y * k,
            width: p.box.w * k,
            height: p.box.h * k,
            transformOrigin: `${(pivot.x - p.box.x) * k}px ${(pivot.y - p.box.y) * k}px`,
          }
        : undefined;
    const bend = (p?: Piece) => (p?.joint ? { ...frame(p, p.joint)!, left: 0, top: 0 } : undefined);
    return {
      tail: frame(rig.tail),
      braidL: frame(rig.braidL),
      braidL2: bend(rig.braidL),
      braidR: frame(rig.braidR),
      braidR2: bend(rig.braidR),
      drape: frame(rig.drape),
      earL: frame(rig.earL),
      earR: frame(rig.earR),
      pagriTail: frame(rig.pagriTail),
      tikka: frame(rig.tikka),
      cloth: frame(rig.cloth),
    };
  }, [rig, k]);

  /** a loose part's own little drawing: just its box of the picture */
  const pieceSvg = (p: Piece, children: ReactNode, onHead = true) => (
    <Svg width={p.box.w * k} height={p.box.h * k} viewBox={`${p.box.x} ${p.box.y} ${p.box.w} ${p.box.h}`}>
      {onHead ? <G transform={HEAD_T}>{children}</G> : children}
    </Svg>
  );
  const braid = (side: 'l' | 'r') => {
    const p = side === 'l' ? rig.braidL : rig.braidR;
    const top = side === 'l' ? frames.braidL : frames.braidR;
    const tip = side === 'l' ? frames.braidL2 : frames.braidR2;
    if (!p || !top || !tip) return null;
    return (
      <Animated.View style={[top, st.braid1]}>
        {pieceSvg(p, <BraidShape a={avatar} side={side} part={1} />)}
        <Animated.View style={[tip, st.braid2]}>{pieceSvg(p, <BraidShape a={avatar} side={side} part={2} />)}</Animated.View>
      </Animated.View>
    );
  };

  return (
    <View ref={hostRef} style={{ width: size, height: size, overflow: 'hidden' }}>
      {/* camera: full view shows the whole S×S drawing scaled down; close-up shows it 1:1, centred on the face */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: (size - S) / 2,
          top: (size - S) / 2,
          width: S,
          height: S,
          transform: st.camera,
        }}
      >
        <Animated.View style={[layer, st.shadow]}>{svg(<Shadow a={avatar} />)}</Animated.View>

        {/* the figure leans and squashes about its feet; everything else rides along */}
        <Animated.View style={[layer, st.figure]}>
          {/* behind the body: back hair, plaits, a ponytail and the pagri's tail, riding the head */}
          <Animated.View style={[layer, st.head]}>
            <Animated.View style={[layer, st.backHair]}>{svg(<BackArt a={avatar} dynamic />)}</Animated.View>
            {braid('l')}
            {braid('r')}
            {rig.tail && frames.tail ? <Animated.View style={[frames.tail, st.tail]}>{pieceSvg(rig.tail, <TailShape a={avatar} />)}</Animated.View> : null}
            {rig.pagriTail && frames.pagriTail ? <Animated.View style={[frames.pagriTail, st.pagriTail]}>{pieceSvg(rig.pagriTail, <PagriTailShape a={avatar} />)}</Animated.View> : null}
          </Animated.View>

          <Animated.View style={[layer, st.body]}>
            {svg(<BodyArt a={avatar} dynamic />)}
            {rig.cloth && frames.cloth ? <Animated.View style={[frames.cloth, st.cloth]}>{pieceSvg(rig.cloth, <ClothTailShape a={avatar} />, false)}</Animated.View> : null}
            <Animated.View style={[layer, st.arm]}>{svg(<ArmArt a={avatar} />)}</Animated.View>
          </Animated.View>

          {/* in front: the head and everything on it */}
          <Animated.View style={[layer, st.head]}>
            {rig.drape && frames.drape ? <Animated.View style={[frames.drape, st.drape]}>{pieceSvg(rig.drape, <DrapeShape a={avatar} />)}</Animated.View> : null}
            {svg(<HeadBase a={avatar} dynamic />)}
            {rig.earL && frames.earL ? <Animated.View style={[frames.earL, st.earring]}>{pieceSvg(rig.earL, <EarringShape a={avatar} side="l" />)}</Animated.View> : null}
            {rig.earR && frames.earR ? <Animated.View style={[frames.earR, st.earring]}>{pieceSvg(rig.earR, <EarringShape a={avatar} side="r" />)}</Animated.View> : null}
            <Animated.View style={[layer, st.face]}>{svg(<FaceArt a={avatar} face={f} />)}</Animated.View>
            <Animated.View style={[layer, st.hairFront]}>{svg(<HairFrontArt a={avatar} dynamic />)}</Animated.View>
            <Animated.View style={[layer, st.face]}>{svg(<FaceArt a={avatar} face={f} part="brows" />)}</Animated.View>
            {rig.tikka && frames.tikka ? <Animated.View style={[frames.tikka, st.tikka]}>{pieceSvg(rig.tikka, <TikkaShape a={avatar} />)}</Animated.View> : null}
            {expression === 'thinking' && !talking && !isListening ? <ThoughtDots k={k} color={theme.faint} /> : null}
          </Animated.View>
        </Animated.View>

        <Emotes ref={emotes} k={k} />
      </Animated.View>

      {/* close-up: the shoulders fade into the background instead of ending in a hard edge */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.zoom }]}>
        <Svg width={size} height={size} viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={backdrop} stopOpacity={0} />
              <Stop offset="1" stopColor={backdrop} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={83} width={100} height={17.5} fill={`url(#${fadeId})`} />
        </Svg>
      </Animated.View>

      <View
        style={StyleSheet.absoluteFill}
        {...responder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel="Your companion. Tap to say hi, stroke to pet, hold to talk and let go to send."
        accessibilityActions={[{ name: 'activate' }, { name: 'longpress' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') onLongPress?.();
          else {
            run('wave');
            onPress?.();
          }
        }}
      />
    </View>
  );
}
