import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { cloudInfo, cloudVoices, type CloudVoice } from '../../lib/brain/cloud';
import { setState, useStore } from '../../lib/store';
import type { CharacterConfig } from '../../lib/types';
import { listDeviceVoices, naturalVoiceAvailable, speak, stopSpeaking, type DeviceVoice, type SpeakOptions } from '../../lib/voice/tts';
import { Icon } from '../icons';
import { useTheme } from '../theme';
import { Button, Chip, feedback, ListRow, Row, Section, ToggleRow } from '../ui';
import { Label, Note, Pad } from './parts';

/** how many voices to list before "Show all" */
const FEW = 5;

const TIP = Platform.select({
  ios: 'For a richer on-phone voice, download an Enhanced or Premium English voice in iPhone Settings → Accessibility → Spoken Content → Voices.',
  android: "For a richer on-phone voice, install English (India) voice data in your phone's text-to-speech settings.",
  default: 'Edge and Chrome have the most natural browser voices.',
});

/**
 * Settings → Voice: the natural (server) voices when the companion server has a voice service,
 * the best voices on this phone, and pace. Tapping a voice picks it and plays a sample.
 */
export function VoiceSection({ children }: { children?: ReactNode }) {
  const t = useTheme();
  const settings = useStore((s) => s.settings);
  const c = useStore((s) => s.character);
  const [natural, setNatural] = useState<CloudVoice[]>([]);
  const [checking, setChecking] = useState(true);
  // the server is reachable but has no ElevenLabs key
  const [noKey, setNoKey] = useState(false);
  const [device, setDevice] = useState<DeviceVoice[]>([]);
  const [allNatural, setAllNatural] = useState(false);
  const [allDevice, setAllDevice] = useState(false);
  const [playing, setPlaying] = useState<string>();

  useEffect(() => {
    let live = true;
    setChecking(true);
    if (settings.serverUrl) cloudInfo(settings.serverUrl).then((i) => live && setNoKey(i.ok && !i.voice));
    else setNoKey(false);
    naturalVoiceAvailable()
      .then((ok) => (ok ? cloudVoices(settings.serverUrl) : []))
      .catch(() => [])
      .then((list) => {
        if (!live) return;
        setNatural(indianFirst(list));
        setChecking(false);
      });
    return () => {
      live = false;
    };
  }, [settings.serverUrl, settings.brain]);

  useEffect(() => {
    listDeviceVoices().then(setDevice);
    return () => stopSpeaking();
  }, []);

  const setVoice = (patch: Partial<CharacterConfig['voice']>) => setState((s) => ({ character: { ...s.character, voice: { ...s.character.voice, ...patch } } }));

  /** plays a sample; the speaker icon on that row lights up while it talks */
  const hear = (key: string, voice?: SpeakOptions['voice']) => {
    feedback('select');
    setPlaying(key);
    speak(`Hi, I'm ${c.name}. It's really nice to talk with you.`, {
      force: true,
      mood: 'happy',
      voice,
      onDone: () => setPlaying((p) => (p === key ? undefined : p)),
    });
  };

  const radio = (on: boolean) => (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? t.accent : t.faint, alignItems: 'center', justifyContent: 'center' }}>
      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} /> : null}
    </View>
  );
  const speaker = (key: string) => <Icon name="speaker" size={20} strokeWidth={1.9} color={playing === key ? t.accent : t.faint} />;
  const few = <T extends { id: string }>(list: T[], all: boolean, chosen?: string) => (all ? list : list.filter((v, i) => i < FEW || v.id === chosen));

  const hasNatural = natural.length > 0;
  const keptOnPhone = !!settings.serverUrl && (settings.brain === 'offline' || settings.brain === 'onDevice');

  return (
    <Section label="Voice">
      <ToggleRow first title="Speak replies aloud" value={settings.voiceReplies} onChange={(v) => setState((s) => ({ settings: { ...s.settings, voiceReplies: v } }))} />

      {hasNatural ? (
        <>
          <Pad>
            <Label>Natural voice</Label>
            <Note>Sounds like a real person. Tap a voice to hear it.</Note>
          </Pad>
          <ListRow
            lead={radio(!c.voice.cloudVoiceId)}
            title="Automatic"
            subtitle="Your server's choice"
            right={speaker('n:auto')}
            onPress={() => {
              setVoice({ cloudVoiceId: undefined });
              hear('n:auto', { engine: 'natural', cloudVoiceId: undefined });
            }}
          />
          {few(natural, allNatural, c.voice.cloudVoiceId).map((v) => (
            <ListRow
              key={v.id}
              lead={radio(c.voice.cloudVoiceId === v.id)}
              title={v.name}
              subtitle={about(v)}
              right={speaker(`n:${v.id}`)}
              onPress={() => {
                setVoice({ cloudVoiceId: v.id });
                hear(`n:${v.id}`, { engine: 'natural', cloudVoiceId: v.id });
              }}
            />
          ))}
          {!allNatural && natural.length > FEW ? <ListRow title={`Show all ${natural.length} voices`} chevron onPress={() => setAllNatural(true)} /> : null}
        </>
      ) : null}

      <Pad>
        <Label>{hasNatural ? 'On-phone voice (offline)' : 'On-phone voice'}</Label>
        {checking || hasNatural ? null : noKey && !keptOnPhone ? (
          <Note>Natural voice: key not set (ELEVENLABS_API_KEY on the companion server), so {c.name} speaks with this device's voice.</Note>
        ) : keptOnPhone ? (
          <Note>The natural voice is off in Offline and On-device modes, so what {c.name} says stays on this phone.</Note>
        ) : (
          <Note>The natural voice comes from the companion server; it isn’t reachable right now (no internet?), so {c.name} speaks with this device's voice.</Note>
        )}
      </Pad>
      <ListRow
        lead={radio(!c.voice.voiceId)}
        title="Automatic"
        subtitle="The best voice on this phone"
        right={speaker('d:auto')}
        onPress={() => {
          setVoice({ voiceId: undefined });
          hear('d:auto', { engine: 'device', voiceId: undefined });
        }}
      />
      {few(device, allDevice, c.voice.voiceId).map((v) => (
        <ListRow
          key={v.id}
          lead={radio(c.voice.voiceId === v.id)}
          title={v.name}
          subtitle={v.detail}
          right={speaker(`d:${v.id}`)}
          onPress={() => {
            setVoice({ voiceId: v.id });
            hear(`d:${v.id}`, { engine: 'device', voiceId: v.id });
          }}
        />
      ))}
      {!allDevice && device.length > FEW ? <ListRow title={`Show all ${device.length} voices`} chevron onPress={() => setAllDevice(true)} /> : null}

      <Pad>
        <Note>{TIP}</Note>
        <Label>Pace</Label>
        <Row>
          {(
            [
              ['Slow', 0.8],
              ['Normal', 0.95],
              ['Quick', 1.1],
            ] as const
          ).map(([l, v]) => (
            <Chip key={l} label={l} active={c.voice.rate === v} onPress={() => setVoice({ rate: v })} />
          ))}
        </Row>
        <Button label={playing === 'test' ? 'Speaking…' : 'Test voice'} kind="secondary" onPress={() => hear('test')} />
        {children}
      </Pad>
    </Section>
  );
}

const isIndian = (v: CloudVoice) => /indian|hindi/i.test(`${v.accent ?? ''} ${v.description ?? ''} ${v.name}`);
const indianFirst = (list: CloudVoice[]) => [...list].sort((a, b) => Number(isIndian(b)) - Number(isIndian(a)));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Indian · female · warm" (long descriptions are left out) */
const about = (v: CloudVoice) =>
  [v.accent, v.gender, v.description && v.description.length <= 28 ? v.description : undefined]
    .filter((x): x is string => !!x)
    .map((x) => cap(x.replace(/[-_]/g, ' ')))
    .concat(v.builtIn === false ? ['Paid plan'] : [])
    .join(' · ') || undefined;
