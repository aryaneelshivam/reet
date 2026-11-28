import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Character } from '../components/character/Character';
import { type, useTheme } from '../components/theme';
import { Icon } from '../components/icons';
import type { Reaction } from '../components/buddy/Buddy';
import { Button, Chip, feedback, IconTap, Row } from '../components/ui';
import { handleUtterance } from '../lib/brain';
import { extractHeuristic } from '../lib/extract';
import { applyExtraction } from '../lib/journal';
import { getState, useStore } from '../lib/store';
import { parseWhen, stripWhen } from '../lib/timeparse';
import { executeTool } from '../lib/tools/actions';
import { useVoiceInput } from '../lib/voice/stt';
import { speak } from '../lib/voice/tts';

type Mode = 'auto' | 'note' | 'reminder' | 'thought' | 'log';

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'auto', label: 'Anything', hint: 'Say or type anything. I’ll work out what to do.' },
  { id: 'note', label: 'Note', hint: 'A quick note to keep.' },
  { id: 'reminder', label: 'Reminder', hint: 'e.g. “Take my tablets at 8pm”' },
  { id: 'thought', label: 'Thought', hint: 'Something on your mind, saved privately.' },
  { id: 'log', label: 'Log my day', hint: 'Tell me how today went. I’ll journal it.' },
];

/**
 * Lightweight capture sheet. Reachable from the home screen, from a home-screen shortcut, or via
 * the deep link companion://capture?mode=reminder&voice=1, so users can jot something down without opening the full app.
 */
export default function Capture() {
  const t = useTheme();
  const params = useLocalSearchParams<{ mode?: Mode; voice?: string }>();
  const c = useStore((s) => s.character);
  const [mode, setMode] = useState<Mode>(params.mode ?? 'auto');
  const [text, setText] = useState('');
  const [result, setResult] = useState<string>();
  const [react, setReact] = useState<Reaction>();
  const voice = useVoiceInput();

  useEffect(() => {
    if (params.voice === '1' && voice.available) voice.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (input: string) => {
    const v = input.trim();
    if (!v) return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    let summary: string;
    if (mode === 'note') summary = (await executeTool({ name: 'take_note', args: { text: v } })).summary;
    else if (mode === 'thought') {
      summary = (await executeTool({ name: 'capture_thought', args: { text: v } })).summary;
      applyExtraction(extractHeuristic(v, getState().people), 'capture');
    } else if (mode === 'reminder') {
      const when = parseWhen(v);
      summary = (await executeTool({ name: 'set_reminder', args: { text: stripWhen(v).replace(/^(to|remind me to)\s+/i, ''), when: when?.toISOString() ?? '' } })).summary;
    } else summary = (await handleUtterance(v, 'capture')).reply;
    setResult(summary);
    setReact({ kind: 'sparkle', key: Date.now() });
    feedback('success');
    speak(summary);
    setText('');
  };

  const mic = async () => {
    if (voice.state === 'listening') {
      const heard = await voice.stop();
      if (heard) {
        setText(heard);
        await save(heard);
      }
    } else await voice.start();
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const listening = voice.state === 'listening';
  return (
    // a centred column on big screens (on the web these open as full pages)
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Character look={c} view="close" idle="calm" react={react} expression={result ? 'happy' : 'neutral'} listening={listening ? Math.max(0.01, voice.level) : 0} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.h2, { color: t.text }]}>Quick capture</Text>
            <Text style={[type.small, { color: t.sub }]}>{MODES.find((m) => m.id === mode)?.hint}</Text>
          </View>
          <IconTap icon="close" label="Close" color={t.sub} onPress={close} />
        </View>
        <Row>
          {MODES.map((m) => (
            <Chip
              key={m.id}
              label={m.label}
              active={mode === m.id}
              onPress={() => {
                setMode(m.id);
                setResult(undefined);
              }}
            />
          ))}
        </Row>
        <Pressable onPress={() => router.replace('/dictate')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="mic" color={t.sub} size={18} />
          <Text style={[type.small, { color: t.sub }]}>Longer thoughts? Dictate a note →</Text>
        </Pressable>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={listening ? 'Listening…' : 'Type here, or tap the mic'}
          placeholderTextColor={t.sub}
          multiline
          style={{ minHeight: 120, backgroundColor: t.card, borderRadius: 18, padding: 16, fontSize: 18, color: t.text, borderWidth: 1, borderColor: t.border, textAlignVertical: 'top' }}
        />
        {result ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Icon name="check" color={t.good} size={20} strokeWidth={2.6} />
            <Text style={[type.body, { color: t.text, flex: 1 }]}>{result}</Text>
          </View>
        ) : null}
        {voice.error ? <Text style={[type.small, { color: t.danger }]}>{voice.error}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            onPress={mic}
            disabled={!voice.available || voice.state === 'transcribing'}
            accessibilityRole="button"
            accessibilityLabel={listening ? 'Stop listening' : 'Talk'}
            style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: listening ? t.pop : t.cardAlt, alignItems: 'center', justifyContent: 'center', opacity: voice.available ? 1 : 0.4 }}
          >
            <Icon name={listening ? 'stop' : 'mic'} color={listening ? '#FFFFFF' : t.text} size={24} />
          </Pressable>
          <Button label="Save" onPress={() => save(text)} disabled={!text.trim()} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}
