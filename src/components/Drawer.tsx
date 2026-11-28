import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Keyboard, LayoutAnimation, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View, type KeyboardEvent, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './theme';
import { feedback } from './ui';

const ND = Platform.OS !== 'web';
const SPRING = { damping: 28, stiffness: 260, mass: 1 };
/** on web, dragging the handle shouldn't select text */
const NO_SELECT = (Platform.OS === 'web' ? { userSelect: 'none', cursor: 'grab', touchAction: 'none' } : {}) as ViewStyle;

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  /** heights the sheet rests at, as fractions of the screen, low to high (default: half and nearly full) */
  snapPoints?: number[];
  /** the sheet's draggable top (the grab handle is drawn above it) */
  header?: ReactNode;
  /** the sheet's body */
  content: ReactNode;
  /**
   * Styles the screen behind the sheet as it opens, from `p`: 0 closed, 1 at the first snap point,
   * 2 fully open. Vaul-style: the screen shrinks back a little.
   */
  backgroundStyle?: (p: Animated.AnimatedInterpolation<number>) => Animated.WithAnimatedValue<ViewStyle>;
  /** the screen behind the sheet */
  children: ReactNode;
  accessibilityLabel?: string;
  /** raise it fully (e.g. while typing; on phones the keyboard does this by itself) */
  raised?: boolean;
}

/**
 * A bottom drawer in the spirit of Vaul (vaul.emilkowal.ski), built from React Native's own
 * Animated and PanResponder so it works on iOS, Android and web: drag the handle to move it
 * between snap points, fling or drag it down to close, tap the dimmed screen to close, and
 * the screen behind shrinks back as it rises. Opening the keyboard raises it fully.
 */
export function Drawer({ open, onClose, snapPoints = [0.5, 0.92], header, content, backgroundStyle, children, accessibilityLabel, raised }: DrawerProps) {
  const t = useTheme();
  const { height: winH } = useWindowDimensions();
  // the space the drawer really has (phones that shrink the window for the keyboard report it here)
  const [boxH, setBoxH] = useState(0);
  const H = boxH || winH;
  const root = useRef<ComponentRef<typeof View>>(null);
  const sheetH = Math.round(H * snapPoints[snapPoints.length - 1]);
  // offsets: 0 = fully open; sheetH = closed (off screen)
  const stops = useMemo(() => snapPoints.map((f) => sheetH - Math.round(H * f)), [snapPoints, sheetH, H]);
  const y = useRef(new Animated.Value(sheetH)).current;
  const at = useRef(sheetH);
  const [mounted, setMounted] = useState(open);
  // how much of the sheet is below the screen at rest, so the body ends at the visible bottom
  const [hidden, setHidden] = useState(0);
  // how much of the drawer the keyboard covers, measured on screen: the body ends above it. Some
  // phones shrink the window for the keyboard (then it covers nothing) and some don't (Expo's
  // edge-to-edge Android apps, iPhones); measuring handles both without moving things twice.
  const [kb, setKb] = useState(0);
  const insets = useSafeAreaInsets();
  const snapTo = useRef<(to: number, done?: () => void) => void>(() => {});

  snapTo.current = (to, done) => {
    at.current = to;
    if (to < sheetH) setHidden(to);
    Animated.spring(y, { toValue: to, useNativeDriver: ND, ...SPRING }).start(({ finished }) => finished && done?.());
  };

  useEffect(() => {
    if (open) {
      setMounted(true);
      y.setValue(sheetH);
      requestAnimationFrame(() => snapTo.current(stops[0]));
    } else if (mounted) {
      Keyboard.dismiss();
      snapTo.current(sheetH, () => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && raised) snapTo.current(stops[stops.length - 1]);
  }, [open, raised, stops]);

  // Android back closes it; typing needs the room, so the keyboard raises it fully
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    // follow the keyboard: rise fully, and keep the body (the message bar) just above it
    const ios = Platform.OS === 'ios';
    const glide = (e: KeyboardEvent) => {
      if (ios && e.duration) LayoutAnimation.configureNext(LayoutAnimation.create(e.duration, LayoutAnimation.Types.keyboard, LayoutAnimation.Properties.opacity));
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      glide(e);
      snapTo.current(stops[stops.length - 1]);
      const top = e.endCoordinates.screenY;
      // Android (edge-to-edge, newer versions): the keyboard's reported top can be the bottom of
      // the screen, so measuring against it finds no overlap. Its height is still right; it leaves
      // out the navigation bar, which the keyboard sits on top of. The window never shrinks for
      // the keyboard there, so the larger of the two is the real overlap.
      const byHeight = Platform.OS === 'android' ? Math.round(e.endCoordinates.height + insets.bottom) : 0;
      const node = root.current;
      if (!node) return setKb(Math.max(e.endCoordinates.height, byHeight));
      node.measureInWindow((_x, y0, _w, h) => setKb(Math.max(byHeight, Math.round(y0 + h - top))));
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      glide(e);
      setKb(0);
    });
    return () => {
      back.remove();
      show.remove();
      hide.remove();
      setKb(0);
    };
  }, [open, onClose, stops, insets.bottom]);

  const pan = useMemo(() => {
    let start = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        y.stopAnimation((v) => (start = v));
        Keyboard.dismiss();
      },
      onPanResponderMove: (_, g) => {
        const next = start + g.dy;
        // past fully open it resists, like a rubber band
        y.setValue(next < 0 ? next * 0.25 : next);
      },
      onPanResponderRelease: (_, g) => {
        const pos = start + g.dy;
        // fling down hard enough, or drag below the lowest stop by a third of the way: close
        if (g.vy > 1.4 || pos > stops[0] + (sheetH - stops[0]) / 3) {
          feedback('light');
          return onClose();
        }
        // otherwise the nearest stop to where the flick was heading
        const aim = pos + g.vy * 180;
        const to = stops.reduce((a, b) => (Math.abs(b - aim) < Math.abs(a - aim) ? b : a));
        if (to !== at.current) feedback('select');
        snapTo.current(to);
      },
      onPanResponderTerminate: () => snapTo.current(at.current),
    });
  }, [stops, sheetH, onClose, y]);

  // 0 closed · 1 first stop · 2 fully open
  const p = y.interpolate({
    inputRange: stops.length > 1 ? [stops[stops.length - 1], stops[0], sheetH] : [stops[0], sheetH],
    outputRange: stops.length > 1 ? [2, 1, 0] : [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View ref={root} onLayout={(e) => setBoxH(Math.round(e.nativeEvent.layout.height))} style={{ flex: 1, backgroundColor: t.bg }}>
      <Animated.View style={[{ flex: 1, overflow: 'hidden', backgroundColor: t.bg }, backgroundStyle?.(p)]}>{children}</Animated.View>
      {mounted ? (
        <>
          {/* no dimming: the screen behind stays bright; tapping it still closes the drawer */}
          <Pressable pointerEvents={open ? 'auto' : 'none'} style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
          <Animated.View
            accessibilityViewIsModal
            accessibilityLabel={accessibilityLabel}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: sheetH,
              backgroundColor: t.bg,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              shadowColor: '#000',
              shadowOpacity: 0.12,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: -6 },
              elevation: 16,
              transform: [{ translateY: y }],
            }}
          >
            <View {...pan.panHandlers} style={NO_SELECT}>
              <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 4 }}>
                <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: t.border }} />
              </View>
              {header}
            </View>
            {/* the body fills what's visible at the current height */}
            {/* the body's own bottom padding covers the home indicator, so the keyboard only needs the rest */}
            <View style={{ flex: 1, marginBottom: hidden + Math.max(0, kb - insets.bottom) }}>{content}</View>
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

/**
 * The same chat, as a panel on the right for wide screens (desktop and tablets in landscape):
 * it slides in and pushes the screen aside rather than covering it, so the character stays in
 * full view. Escape closes it on the web.
 */
export function SidePanel({ open, onClose, width = 420, header, content, children, accessibilityLabel }: { open: boolean; onClose: () => void; width?: number; header?: ReactNode; content: ReactNode; children: ReactNode; accessibilityLabel?: string }) {
  const t = useTheme();
  const w = useRef(new Animated.Value(open ? width : 0)).current;
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(w, { toValue: open ? width : 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [open, width, w]);

  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const key = (e: { key: string }) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onClose]);

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>{children}</View>
      {mounted ? (
        <Animated.View style={{ width: w, overflow: 'hidden' }}>
          <View
            accessibilityViewIsModal={false}
            accessibilityLabel={accessibilityLabel}
            style={{ width, flex: 1, paddingTop: 8, backgroundColor: t.bg, borderLeftWidth: 1, borderLeftColor: t.border, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 18, shadowOffset: { width: -4, height: 0 } }}
          >
            {header}
            <View style={{ flex: 1 }}>{content}</View>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
