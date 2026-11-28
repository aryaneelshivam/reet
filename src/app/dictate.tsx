import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Reaction } from '../components/buddy/Buddy';
import { Character } from '../components/character/Character';
import { Highlighted, MarkLegend } from '../components/Highlighted';
import { Icon } from '../components/icons';
import { type, useTheme } from '../components/theme';
import { Button, feedback, IconTap, PulseRing, Tap, toast } from '../components/ui';
import { extractHeuristic } from '../lib/extract';
import { noteMood, reactionOf, readFeeling } from '../lib/feeling';
import { titleFrom } from '../lib/highlight';
import { addNote, applyExtraction } from '../lib/journal';
import { getState, useStore } from '../lib/store';
import type { Expression } from '../lib/types';
import { useDictation } from '../lib/voice/dictation';

const ND = Platform.OS !== 'web';

/**
 * Dictation: talk through your day and it's written down as you go (Whisper on the phone), with
 * the important words highlighted. The companion listens along, its face following what you
 * say: a smile for good news, concern when you're worried, a thinking look for questions.
 * Done saves it as a note you can read and edit.
 */
export default function Dictate() {
  const t = useTheme();
  const c = useStore((s) => s.character);
  const d = useDictation();
  const [face, setFace] = useState<Expression>('happy');
  const [react, setReact] = useState<Reaction>();
  const changedAt = useRef(0);
  const lastReaction = useRef<string | undefined>(undefined);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [saving, setSaving] = useState(false);

  const text = d.segments.join(' ');
  const live = `${d.segments.slice(-2).join(' ')} ${d.interim}`.trim();
  const listening = d.state === 'listening';

  // the face follows what's being said; held a moment so it doesn't flicker
  useEffect(() => {
    if (!live) return;
    const f = readFeeling(live);
    const now = Date.now();
    if (f.expression !== face && (now - changedAt.current > 1400 || f.expression !== 'neutral')) {
      setFace(f.expression);
      changedAt.current = now;
    }
    if (f.reaction && f.reaction !== lastReaction.current) {
      lastReaction.current = f.reaction;
      setReact(reactionOf(f.reaction));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // a small nod each time a phrase is written down: "mm-hm, I'm with you"
  useEffect(() => {
    if (!d.segments.length) return;
    if (!lastReaction.current || Date.now() - changedAt.current > 2500) setReact(reactionOf('nod'));
    lastReaction.current = undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.segments.length]);

  // start listening straight away
  useEffect(() => {
    d.start();
    return () => {
      d.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async () => {
    feedback('light');
    if (listening) await d.pause();
    else await d.start();
  };

  const done = async () => {
    setSaving(true);
    await d.finish();
    const all = `${[...d.segments].join(' ')} ${d.interim}`.trim();
    setSaving(false);
    if (!all) return close();
    const mood = noteMood(all);
    const id = addNote(all, { kind: 'journal', title: titleFrom(all), mood });
    // like anything they tell the companion: notice the people, moods and dates in it; and log the
    // note's overall sentiment (not just its first feeling word) to the mood journal
    const ex = extractHeuristic(all, getState().people);
    if (mood) ex.mood = { mood, intensity: ex.mood?.intensity ?? 3 };
    applyExtraction(ex, 'capture');
    feedback('success');
    toast('Saved to your notes');
    router.replace({ pathname: '/note/[id]', params: { id } });
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const leave = () => {
    if (!text && !d.interim) return close();
    const discard = () => {
      d.pause();
      close();
    };
    if (Platform.OS === 'web') discard();
    else Alert.alert('Discard this note?', 'What you said so far won’t be saved.', [{ text: 'Keep going', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: discard }]);
  };

  const status = d.error ?? (listening ? (d.pending ? 'Listening… writing it down' : 'Listening… talk about anything') : d.pending || saving ? 'Writing it down…' : d.state === 'paused' ? 'Paused' : 'Tap the mic to start');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10 }}>
          <IconTap icon="close" label="Close" onPress={leave} />
          <Text style={[type.h2, { color: t.text }]}>Dictate</Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={{ alignItems: 'center' }}>
          <Character look={c} view="close" expression={face} size={170} react={react} idle="calm" />
          <Text style={[type.small, { color: d.error ? t.danger : t.sub, marginTop: 4 }]}>{status}</Text>
        </View>

        <ScrollView
          ref={scroll}
          style={{ flex: 1, marginTop: 14 }}
          contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 24, gap: 14 }}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          {text || d.interim ? (
            <Highlighted text={text} trailing={d.interim} style={{ fontSize: 21, lineHeight: 32, color: t.text }} />
          ) : (
            <Text style={{ fontSize: 21, lineHeight: 32, color: t.faint }}>How was your day? What’s on your mind? Just talk, and I’ll write it down.</Text>
          )}
          {listening && d.pending ? <WritingDots color={t.sub} /> : null}
          {text ? <MarkLegend /> : null}
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
          <Tap
            onPress={toggle}
            disabled={!d.available || saving}
            accessibilityRole="button"
            accessibilityLabel={listening ? 'Pause' : 'Start talking'}
            scaleTo={0.9}
            style={{ width: 68, height: 68, alignItems: 'center', justifyContent: 'center', opacity: d.available ? 1 : 0.4 }}
          >
            {listening ? <PulseRing color={t.pop} size={68 + d.level * 14} speed={1100} /> : null}
            <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: listening ? t.pop : t.accent, alignItems: 'center', justifyContent: 'center' }}>
              {listening ? <View style={{ flexDirection: 'row', gap: 6 }}><View style={{ width: 6, height: 22, borderRadius: 3, backgroundColor: '#FFFFFF' }} /><View style={{ width: 6, height: 22, borderRadius: 3, backgroundColor: '#FFFFFF' }} /></View> : <Icon name="mic" color="#FFFFFF" size={28} />}
            </View>
          </Tap>
          <Button label={saving ? 'Saving…' : 'Done'} onPress={done} disabled={saving || (!text && !d.interim && !d.pending)} style={{ flex: 1 }} />
        </View>
      </View>
    </SafeAreaView>
  );
}

/** Three dots while Whisper writes down the last phrase. */
function WritingDots({ color }: { color: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 900, useNativeDriver: ND }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, opacity: a.interpolate({ inputRange: [0, (i + 1) / 4, 1], outputRange: [0.25, 1, 0.25] }) }} />
      ))}
    </View>
  );
}
