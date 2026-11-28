import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Text, View } from 'react-native';
import { addExperience } from '../lib/journal';
import { addBond, useStore } from '../lib/store';
import { speak } from '../lib/voice/tts';
import { Character } from './character/Character';
import { type, useTheme } from './theme';
import { Button } from './ui';

const PHASES = [
  { label: 'Breathe in…', ms: 4000, to: 1 },
  { label: 'Hold…', ms: 4000, to: 1 },
  { label: 'And out…', ms: 6000, to: 0 },
];
const ROUNDS = 4;

/** A shared, non-chat experience: the character breathes with the user. */
export function Breathe({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const c = useStore((s) => s.character);
  const scale = useRef(new Animated.Value(0)).current;
  const [phase, setPhase] = useState(0);
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPhase(0);
    setRound(0);
    setDone(false);
    speak("Let's breathe together. Follow me.");
  }, [visible]);

  useEffect(() => {
    if (!visible || done) return;
    const p = PHASES[phase];
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const anim = Animated.timing(scale, { toValue: p.to, duration: p.ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    anim.start();
    const timer = setTimeout(() => {
      if (phase === PHASES.length - 1) {
        if (round + 1 >= ROUNDS) {
          setDone(true);
          addExperience('breathing', 'Breathed together', '🌬️');
          addBond(5);
          speak('That was lovely. Thank you for breathing with me.');
          return;
        }
        setRound((r) => r + 1);
        setPhase(0);
      } else setPhase((x) => x + 1);
    }, p.ms);
    return () => {
      clearTimeout(timer);
      anim.stop();
    };
  }, [visible, phase, round, done, scale]);

  const s = scale.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.25] });

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', gap: 28, padding: 24 }}>
        <Animated.View style={{ transform: [{ scale: s }] }}>
          <Character look={c} expression={done ? 'love' : phase === 1 ? 'thinking' : 'neutral'} size={200} />
        </Animated.View>
        <Text style={[type.title, { color: t.text, textAlign: 'center' }]}>{done ? 'Well done 💛' : PHASES[phase].label}</Text>
        <Text style={[type.body, { color: t.sub }]}>{done ? 'Breathing together, logged.' : `Round ${round + 1} of ${ROUNDS}`}</Text>
        <Button label={done ? 'Back to us' : 'Stop'} kind={done ? 'primary' : 'ghost'} onPress={onClose} />
      </View>
    </Modal>
  );
}
