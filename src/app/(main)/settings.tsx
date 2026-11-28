import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { Character } from '../../components/character/Character';
import { Label, Note, Pad } from '../../components/settings/parts';
import { VoiceSection } from '../../components/settings/VoiceSection';
import { type, useTheme } from '../../components/theme';
import { Button, Chip, Field, ListRow, Row, Columns, Screen, Section, toast, ToggleRow } from '../../components/ui';
import { resolveBrain, type ActiveBrain } from '../../lib/brain';
import { cloudInfo } from '../../lib/brain/cloud';
import { DEFAULT_SERVER, isHosted } from '../../lib/config';
import { scheduleNudges } from '../../lib/proactive';
import { resetState, setState, useStore } from '../../lib/store';
import type { BrainMode } from '../../lib/types';
import { startDownloads, useModelStatus, type Part } from '../../lib/models';
import { sttSupported } from '../../lib/voice/stt';

const BRAIN_LABEL: Record<ActiveBrain, string> = { cloud: 'Cloud (Claude)', onDevice: 'On-device', offline: 'Offline basics' };
const BRAIN_MODES: { id: BrainMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'onDevice', label: 'On-device' },
  { id: 'offline', label: 'Offline' },
];

export default function Settings() {
  const t = useTheme();
  const settings = useStore((s) => s.settings);
  const c = useStore((s) => s.character);
  const checkInHour = useStore((s) => s.user.checkInHour);
  const [active, setActive] = useState<ActiveBrain>();
  const [server, setServer] = useState(settings.serverUrl);
  const [serverOk, setServerOk] = useState<boolean>();
  // the hosted server needs nothing from them: the address field only opens for a different one
  const [custom, setCustom] = useState(!isHosted(settings.serverUrl));
  // which of the server's keys are set, for the "key not set" notes
  const [keys, setKeys] = useState<{ ok: boolean; chat: boolean; voice: boolean }>();
  const models = useModelStatus();

  useEffect(() => {
    resolveBrain().then(setActive);
    if (settings.serverUrl) cloudInfo(settings.serverUrl).then(setKeys);
    else setKeys(undefined);
  }, [settings.brain, settings.serverUrl]);

  const upd = (patch: Partial<typeof settings>) => setState((s) => ({ settings: { ...s.settings, ...patch } }));
  const updChar = (patch: Partial<typeof c>) => setState((s) => ({ character: { ...s.character, ...patch } }));

  const testServer = async () => {
    const info = await cloudInfo(server.trim());
    const ok = info.ok;
    setServerOk(ok);
    setKeys(info);
    if (ok) {
      upd({ serverUrl: server.trim(), serverChosen: true });
      toast('Connected');
    } else toast("Couldn't reach it", 'close');
  };

  const useHosted = () => {
    upd({ serverUrl: DEFAULT_SERVER, serverChosen: true });
    setServer(DEFAULT_SERVER);
    setServerOk(undefined);
    setCustom(false);
    toast('Using the hosted server');
  };

  const erase = () => {
    const go = () => {
      resetState();
      router.replace('/onboarding');
    };
    if (Platform.OS === 'web') go();
    else
      Alert.alert('Erase everything?', `${c.name} will forget you and all memories. This can't be undone.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Erase', style: 'destructive', onPress: go },
      ]);
  };

  return (
    <Screen size="wide" title="Settings">
      <Columns
        left={
          <>
            <Section label="Companion">
              <Pad first>
                <View style={{ alignItems: 'center' }}>
                  <Character look={c} view={c.view} backdrop={t.card} expression="happy" size={170} />
                </View>
                <Field value={c.name} onChangeText={(name) => updChar({ name })} placeholder="Name" accessibilityLabel="Companion name" />
                <Row style={{ justifyContent: 'center' }}>
                  <Chip label="Full body" active={c.view !== 'close'} onPress={() => updChar({ view: 'full' })} />
                  <Chip label="Close-up" active={c.view === 'close'} onPress={() => updChar({ view: 'close' })} />
                </Row>
                <Button label="Customize look" kind="secondary" onPress={() => router.push('/avatar')} />
              </Pad>
            </Section>

            <VoiceSection>
              {Platform.OS !== 'web' ? (
                <Note>Voice model (listening): {partText(models.voice, models.progress)}</Note>
              ) : !sttSupported ? (
                <Note>This browser has no speech recognition. Try Chrome or the phone app.</Note>
              ) : null}
            </VoiceSection>

            <Section label="Check-ins">
              <ToggleRow
                first
                title="Thoughts and check-ins"
                subtitle={`${c.name} reaches out now and then`}
                value={settings.proactive}
                onChange={(v) => {
                  upd({ proactive: v });
                  scheduleNudges().catch(() => {});
                }}
              />
              <ToggleRow title="Quiet journaling" subtitle="Notice moods, people and habits as you talk" value={settings.ambientLogging} onChange={(v) => upd({ ambientLogging: v })} />
              <Pad>
                <Label>Daily check-in</Label>
                <Row>
                  {[
                    ['Morning', 9],
                    ['Midday', 13],
                    ['Evening', 19],
                    ['Night', 21],
                  ].map(([l, h]) => (
                    <Chip
                      key={l as string}
                      label={l as string}
                      active={checkInHour === h}
                      onPress={() => {
                        setState((s) => ({ user: { ...s.user, checkInHour: h as number } }));
                        scheduleNudges().catch(() => {});
                      }}
                    />
                  ))}
                </Row>
              </Pad>
            </Section>
          </>
        }
        right={
          <>
            <Section label="Brain">
              <ListRow first title="Thinking with" right={<Text style={[type.body, { color: t.sub }]}>{active ? BRAIN_LABEL[active] : '…'}</Text>} />
              <Pad>
                <Row>
                  {BRAIN_MODES.map((b) => (
                    <Chip key={b.id} label={b.label} active={settings.brain === b.id} onPress={() => upd({ brain: b.id })} />
                  ))}
                </Row>
                <Note>Auto uses the cloud when the companion server is reachable, then on-device models, then built-in offline replies. Phone commands always run on-device.</Note>
                <Label>Companion server</Label>
                {custom ? (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Field value={server} onChangeText={setServer} placeholder="https://your-server.example" autoCapitalize="none" autoCorrect={false} style={{ flex: 1 }} />
                      <Button label={serverOk === undefined ? 'Connect' : serverOk ? 'Connected' : 'Retry'} kind="secondary" onPress={testServer} />
                    </View>
                    <Button label="Use the hosted server" kind="ghost" onPress={useHosted} />
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: !keys ? t.faint : keys.ok ? t.good : t.warn }} />
                    <Text style={[type.body, { color: t.text, flex: 1 }]}>{!keys ? 'Hosted server · checking…' : keys.ok ? 'Hosted server · connected' : 'Hosted server · not reachable'}</Text>
                    <Button label="Change" kind="ghost" onPress={() => setCustom(true)} />
                  </View>
                )}
                {keys ? (
                  !keys.ok ? (
                    <Note>
                      {isHosted(settings.serverUrl) ? 'Can’t reach it right now (no internet?).' : 'Server not reachable.'} Replies use {Platform.OS === 'web' ? 'the built-in offline brain' : 'the on-device brain'} until
                      it is.
                    </Note>
                  ) : (
                    <>
                      <KeyLine hosted={isHosted(settings.serverUrl)} on={keys.chat} label="Claude replies" env="ANTHROPIC_API_KEY" off="replies use the built-in offline brain" />
                      <KeyLine hosted={isHosted(settings.serverUrl)} on={keys.voice} label="Natural voice" env="ELEVENLABS_API_KEY" off="replies use this device's voice" />
                    </>
                  )
                ) : null}
                {models.chat === 'unsupported' ? (
                  <Note>On-device models run in the iOS and Android app, not on web.</Note>
                ) : (
                  <>
                    <Note>Offline brain: {partText(models.chat, models.progress)}</Note>
                    {/* only when something's waiting for Wi-Fi or failed: let them fetch it now anyway */}
                    {!models.done && models.voice !== 'downloading' && models.chat !== 'downloading' ? <Button label="Download now" kind="secondary" onPress={() => startDownloads()} /> : null}
                  </>
                )}
              </Pad>
            </Section>

            <Section label="Privacy">
              <Pad first>
                <Note>
                  Everything is stored only on this phone. Voice is transcribed on your phone. In cloud mode, your messages go to the companion server, which sends them to Claude to write replies; with a natural voice,
                  the server also sends each reply to its voice service to be spoken. Nothing is used for advertising.
                </Note>
              </Pad>
              <ListRow title="Erase everything and start over" danger onPress={erase} />
            </Section>
          </>
        }
      />
    </Screen>
  );
}

/** How a background download is doing, in plain words. */
function partText(p: Part, progress: number) {
  switch (p) {
    case 'ready':
      return 'ready';
    case 'downloading':
      return `downloading in the background… ${Math.round(progress * 100)}%`;
    case 'waiting':
      return 'not downloaded yet; it downloads by itself on Wi-Fi';
    case 'failed':
      return 'download didn’t finish; it’ll try again on Wi-Fi';
    default:
      return 'not needed here';
  }
}

/** One of the server's keys: on, or "key not set" with what happens instead. */
function KeyLine({ on, label, env, off, hosted }: { on: boolean; label: string; env: string; off: string; hosted?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: on ? t.good : t.warn }} />
      <Text style={[type.small, { color: t.sub, flex: 1 }]}>
        <Text style={{ color: t.text, fontWeight: '600' }}>{label}: </Text>
        {on ? 'on' : hosted ? `not available right now, so ${off}.` : `key not set (${env} on the server), so ${off}.`}
      </Text>
    </View>
  );
}
