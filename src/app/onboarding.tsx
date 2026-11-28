import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarBuilder } from '../components/avatar/AvatarBuilder';
import type { Reaction } from '../components/buddy/Buddy';
import { presetOf, type Avatar } from '../components/buddy/avatar';
import { Icon } from '../components/icons';
import { Burst, Guide, In, Journey, Reward, Shimmer, Sky, Tip } from '../components/onboarding/kit';
import { type, useTheme } from '../components/theme';
import { Button, Chip, Choice, Field, IconTap, Row, Tap } from '../components/ui';
import { addExperience } from '../lib/journal';
import { getModelStatus, markAnnounced, onWifi, startDownloads, useModelStatus } from '../lib/models';
import { addBond, bondLevel, getState, setState } from '../lib/store';
import type { Expression, Personality } from '../lib/types';
import { speak, stopSpeaking } from '../lib/voice/tts';

const ND = Platform.OS !== 'web';
const tap = (style = Haptics.ImpactFeedbackStyle.Light) => {
  if (Platform.OS !== 'web') Haptics.impactAsync(style).catch(() => {});
};
const success = () => {
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};

/** Each personality, and how it sounds: the character says the sample when you pick it. */
const PRESETS: { name: string; emoji: string; blurb: string; sample: string; react: Reaction['kind']; expr: Expression; p: Personality }[] = [
  { name: 'Sunny', emoji: '☀️', blurb: 'Bubbly, silly, always happy to see you', sample: 'Good morning, sunshine! What fun thing are we doing today?', react: 'cheer', expr: 'happy', p: { playfulness: 0.9, directness: 0.3, chattiness: 0.8, curiosity: 0.8 } },
  { name: 'Cozy', emoji: '🧸', blurb: 'Soft-spoken and patient, like a warm blanket', sample: 'Hey you. No rush at all. Tell me about your day whenever you’re ready.', react: 'comfort', expr: 'love', p: { playfulness: 0.3, directness: 0.2, chattiness: 0.4, curiosity: 0.5 } },
  { name: 'Sage', emoji: '🌿', blurb: 'Calm and thoughtful, gently honest', sample: 'That sounds like a lot. Which part of it matters most to you?', react: 'nod', expr: 'thinking', p: { playfulness: 0.35, directness: 0.7, chattiness: 0.5, curiosity: 0.8 } },
  { name: 'Cheeky', emoji: '😏', blurb: 'Teasing and witty, tells it like it is', sample: 'Skipped lunch again? Bold move. Go eat something, I’ll wait.', react: 'preen', expr: 'happy', p: { playfulness: 0.9, directness: 0.75, chattiness: 0.7, curiosity: 0.6 } },
];

const CHECK_INS: { label: string; time: string; hour: number; line: (n: string) => string }[] = [
  { label: 'Morning', time: '9:00 am', hour: 9, line: (n) => `Morning it is! I’ll say hi with your chai, ${n}, and we’ll plan a good day.` },
  { label: 'Midday', time: '1:00 pm', hour: 13, line: () => 'A little midday hello. Perfect for a breather between everything.' },
  { label: 'Evening', time: '7:00 pm', hour: 19, line: () => 'Evenings are lovely. I’ll pop in to hear how your day went.' },
  { label: 'Night', time: '9:00 pm', hour: 21, line: () => 'A cozy night-time chat to let the day go. I like that.' },
];

const NAME_IDEAS = ['Mitra', 'Sakhi', 'Laddoo', 'Tara', 'Mithu', 'Sona', 'Chanda', 'Raju', 'Gullu', 'Pari', 'Chikoo', 'Bunty'];

/** While the downloads run: a peek at what they'll be able to do. */
const TIPS: { icon: string; title: string; body: string }[] = [
  { icon: '🎙️', title: 'Hold me to talk', body: 'Press and hold, say anything, let go. Tap the lock to keep talking hands-free.' },
  { icon: '💬', title: 'Swipe up to chat', body: 'Prefer typing? Swipe up any time and we can text instead.' },
  { icon: '📝', title: 'Dump your thoughts', body: 'Tap dictate and just talk. I’ll turn it into a tidy note and highlight what matters.' },
  { icon: '🌈', title: 'Your mood, gently tracked', body: 'Your notes and chats fill a mood journal with patterns you can look back on.' },
  { icon: '⏰', title: '“Remind me to call Maa at 6”', body: 'Ask me for reminders, notes, messages and more. I’ll take care of it.' },
  { icon: '🔒', title: 'Your memories stay yours', body: 'See or delete anything I remember, any time, in Memories.' },
];

/** a soft glow behind the character, a different one for each step */
const HALOS = ['#FFE1E8', '#FFF0D4', '#E6F0FF', '#FFE6D6', '#EAF6EA', '#F0E6FF', '#E4F4FA', '#FFE1EC'];

/**
 * Mobile first. Phones: one column, the character scaled down a little on short screens and up on
 * big phones and portrait tablets. Wide screens (landscape tablets, desktop): two columns, the
 * character large on the left, the step in a card on the right.
 */
function useLayout() {
  const { width: W, height: H } = useWindowDimensions();
  const wide = W >= 820 && W > H * 1.05;
  const short = !wide && H < 700;
  const k = wide ? Math.max(0.7, Math.min(1.5, (H - 300) / 300)) : short ? Math.max(0.62, (H - 260) / 480) : W >= 600 ? 1.3 : 1;
  return {
    wide,
    short,
    /** the step card's width on wide screens */
    side: Math.min(480, Math.max(380, W * 0.4)),
    /** the character's size for a step that asks for `base` on a regular phone */
    // wide: leave room under the character for the header and their speech bubble
    guide: (base: number) => Math.round(Math.max(96, Math.min(wide ? Math.min(420, H - 230) : 320, base * k))),
  };
}

type Look = { avatar: Avatar };
/** The look's own name: the preset person it is; undefined for a custom person. */
const nameFor = (l: Look) => presetOf(l.avatar)?.label;

type Step = 'welcome' | 'you' | 'create' | 'name' | 'personality' | 'checkin' | 'ready' | 'promise';
/** 'ready' (the downloads) only when there's something to download: not on web, nor if done */
const ALL_STEPS: Step[] = ['welcome', 'you', 'create', 'name', 'personality', 'checkin', 'ready', 'promise'];

/**
 * Onboarding is the first conversation, not a form. The character is on every step, talking you
 * through it and reacting to what you pick; every step you finish pops a milestone on the journey
 * bar and unlocks something, building to the pinky promise and a "welcome home" at the end.
 *
 * hello → your name → create your companion → name them → what they're like → when to check in →
 * getting ready (the one-time downloads) → the pinky promise → welcome home.
 */
export default function Onboarding() {
  const t = useTheme();
  const init = getState();
  const [STEPS] = useState(() => ALL_STEPS.filter((x) => x !== 'ready' || !getModelStatus().done));
  const models = useModelStatus();
  const lay = useLayout();
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const step = STEPS[i];
  const [userName, setUserName] = useState('');
  const [look, setLook] = useState<Look>({ avatar: init.character.avatar });
  const [petName, setPetName] = useState<string>(nameFor(look) ?? init.character.name);
  const [preset, setPreset] = useState(-1);
  const [checkIn, setCheckIn] = useState(19);
  const [promised, setPromised] = useState(0);
  const [finale, setFinale] = useState(false);
  const [react, setReact] = useState<Reaction | undefined>();
  const [line, setLine] = useState<string | null>(null);
  const [reward, setReward] = useState({ text: '', k: 0 });
  const [burst, setBurst] = useState(0);
  const [tipAt, setTipAt] = useState(0);
  const hold = useRef(new Animated.Value(0)).current;
  const holdTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const user = userName.trim() || 'friend';
  const pet = petName.trim() || 'your companion';

  const say = (text: string | null, kind?: Reaction['kind']) => {
    setLine(text);
    if (kind) setReact({ kind, key: Date.now() });
  };
  // each step starts with its own line
  useEffect(() => setLine(null), [step]);
  useEffect(() => () => stopSpeaking(), []);

  /** what finishing each step unlocks (shown as it pops on the journey bar) */
  const unlocks: Partial<Record<Step, () => string>> = {
    you: () => `${pet} knows your name`,
    create: () => 'A look all their own',
    name: () => `Say hello to ${pet}`,
    personality: () => `${PRESETS[Math.max(0, preset)].name} personality`,
    checkin: () => 'Daily check-ins',
    ready: () => (getModelStatus().done ? 'Offline voice and brain' : 'Downloading in the background'),
  };

  const next = () => {
    tap();
    stopSpeaking();
    const u = unlocks[step]?.();
    if (u) {
      setReward({ text: u, k: Date.now() });
      setBurst(Date.now());
    }
    setDir(1);
    setI((n) => Math.min(n + 1, STEPS.length - 1));
  };
  const back = () => {
    stopSpeaking();
    setDir(-1);
    setI((n) => Math.max(0, n - 1));
  };

  // the "you" step: they react as you type your name (once you pause)
  useEffect(() => {
    if (step !== 'you') return;
    const n = userName.trim();
    if (!n) return say(null);
    const id = setTimeout(() => say(n.length < 2 ? 'Keep going…' : `${n}! What a lovely name. I’ll remember it.`, n.length < 2 ? undefined : 'nod'), 550);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName, step]);

  // the "ready" step: rotate through what they'll be able to do
  useEffect(() => {
    if (step !== 'ready') return;
    const id = setInterval(() => setTipAt((n) => (n + 1) % TIPS.length), 4200);
    return () => clearInterval(id);
  }, [step]);
  // …and celebrate when the downloads finish while they're watching
  const wasDone = useRef(models.done);
  useEffect(() => {
    if (step === 'ready' && models.done && !wasDone.current) {
      success();
      setBurst(Date.now());
      say(`Done! I can hear you and think right here on your phone now, even offline.`, 'cheer');
    }
    wasDone.current = models.done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models.done, step]);

  const finish = () => {
    stopSpeaking();
    const name = petName.trim() || 'Mitra';
    setState((s) => ({
      onboarded: true,
      character: { ...s.character, ...look, personality: PRESETS[Math.max(0, preset)].p, name },
      user: { ...s.user, name: userName.trim(), checkInHour: checkIn, metAt: Date.now() },
      chat: [
        {
          id: 'hello',
          role: 'companion',
          at: Date.now(),
          text: `Hi ${user}! I'm ${name}, and I'm so happy to be here with you. Tap me to say hi, hold me to talk, or swipe up to chat. Anything you tell me, you can see and delete in Memories.`,
        },
      ],
    }));
    addExperience('milestone', 'The day we met', '👋');
    addBond(10);
    router.replace('/');
  };

  // ---- the pinky promise: hold, and they get happier as it fills
  const startHold = () => {
    if (promised >= 1) return;
    tap();
    Animated.timing(hold, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
    let p = 0;
    holdTimer.current = setInterval(() => {
      p += 0.1;
      setPromised(p);
      tap(p > 0.6 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Soft);
      if (p >= 0.999) {
        clearInterval(holdTimer.current);
        tap(Haptics.ImpactFeedbackStyle.Heavy);
        success();
        setBurst(Date.now());
        say('Pinky promise! 🤙', 'love');
        speak(`Pinky promise! I'm here for you, ${user}.`);
        setTimeout(() => setFinale(true), 1300);
      }
    }, 160);
  };
  const endHold = () => {
    if (promised >= 1) return;
    clearInterval(holdTimer.current);
    if (promised > 0.05) say('Almost! Hold it all the way.', 'shake');
    setPromised(0);
    Animated.timing(hold, { toValue: 0, duration: 250, useNativeDriver: false }).start();
  };

  // ---- the "create" step: the full-screen avatar editor
  if (step === 'create' && !finale) {
    return (
      <AvatarBuilder
        initial={look.avatar}
        title="Create your companion"
        onClose={back}
        onDone={(a) => {
          // Keep a name the user typed; otherwise follow the preset they ended on.
          const before = nameFor(look);
          const after = presetOf(a)?.label;
          if (after && (!petName.trim() || petName === before)) setPetName(after);
          setLook((l) => ({ ...l, avatar: a }));
          next();
        }}
      />
    );
  }

  if (finale) return <Finale avatar={look.avatar} user={user} pet={pet} preset={PRESETS[Math.max(0, preset)]} checkIn={CHECK_INS.find((c) => c.hour === checkIn)!} onGo={finish} />;

  const heading = (title: string, sub?: string, delay = 120) => (
    <In delay={delay} style={{ gap: 6 }}>
      <Text style={[type.title, { color: t.text, textAlign: 'center' }]}>{title}</Text>
      {sub ? <Text style={[type.body, { color: t.sub, textAlign: 'center' }]}>{sub}</Text> : null}
    </In>
  );
  // on big screens the character stands full-length and large in its own column
  const guide = (o: { line: string; expr: Expression; size?: number; view?: 'close' | 'full' }) => (
    <Guide avatar={look.avatar} expression={o.expr} line={line ?? o.line} react={react} size={lay.wide ? lay.guide(300) : lay.guide(o.size ?? 170)} view={lay.wide ? 'full' : o.view} halo={HALOS[i % HALOS.length]} />
  );

  let top: ReactNode = null;
  let content: ReactNode;
  let cta: ReactNode;
  switch (step) {
    case 'welcome': {
      const features: [string, string][] = [
        ['🎙️', 'Talk to me'],
        ['🧠', 'I remember'],
        ['🌈', 'Track your mood'],
      ];
      top = guide({ line: `Hi! I’m so glad you found me. Go on, tap me!`, expr: 'happy', size: 230, view: 'full' });
      content = (
        <>
          {heading('Meet your companion', 'Someone to talk to, who remembers what matters to you and checks in when you need it.', 300)}
          <Row style={{ justifyContent: 'center' }}>
            {features.map(([e, l], n) => (
              <In key={l} delay={550 + n * 120} y={14}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
                  <Text style={{ fontSize: 14 }}>{e}</Text>
                  <Text style={{ color: t.text, fontSize: 14, fontWeight: '500' }}>{l}</Text>
                </View>
              </In>
            ))}
          </Row>
        </>
      );
      cta = (
        <Button
          label="Let’s begin"
          onPress={() => {
            // the one-time downloads start now, quietly, if we're on Wi-Fi; the 'ready' step shows them
            onWifi().then((w) => {
              if (w) void startDownloads();
            });
            next();
          }}
        />
      );
      break;
    }
    case 'you':
      top = guide({ line: 'First things first. What should I call you?', expr: userName.trim() ? 'happy' : 'surprised', size: 150 });
      content = (
        <>
          <In delay={200}>
            <Field value={userName} onChangeText={setUserName} placeholder="Your name" autoCapitalize="words" autoFocus returnKeyType="next" onSubmitEditing={() => userName.trim() && next()} style={{ textAlign: 'center', fontSize: 22, fontWeight: '600' }} />
          </In>
          <Tip>Only you and your companion ever see this.</Tip>
        </>
      );
      cta = <Button label={userName.trim() ? `That’s me, ${userName.trim()}` : 'Continue'} onPress={next} disabled={!userName.trim()} />;
      break;
    case 'name': {
      const base = nameFor(look);
      const ideas = [...(base ? [base] : []), ...NAME_IDEAS.filter((n) => n !== base)].slice(0, 6);
      const pick = (n: string) => {
        tap(Haptics.ImpactFeedbackStyle.Medium);
        setPetName(n);
        say(n === base ? `${n}! That’s my name. You remembered.` : `${n}? Ooh, I love it. ${n} it is!`, 'cheer');
      };
      top = guide({ line: `Nice to meet you, ${user}! Now… what would you like to call me?`, expr: 'love', size: 150 });
      content = (
        <>
          <In delay={200} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field value={petName} onChangeText={setPetName} placeholder="Companion name" autoCapitalize="words" style={{ textAlign: 'center', fontSize: 22, fontWeight: '600' }} />
            </View>
            <Dice onRoll={() => pick(NAME_IDEAS.filter((n) => n !== petName)[Math.floor(Math.random() * (NAME_IDEAS.length - 1))])} />
          </In>
          <Row style={{ justifyContent: 'center' }}>
            {ideas.map((n, k) => (
              <In key={n} delay={320 + k * 60} y={10}>
                <Chip label={n} active={petName === n} onPress={() => pick(n)} />
              </In>
            ))}
          </Row>
          <Tip delay={800}>Roll the dice for a surprise name.</Tip>
        </>
      );
      cta = <Button label={petName.trim() ? `Call me ${petName.trim()}` : 'Continue'} onPress={next} disabled={!petName.trim()} />;
      break;
    }
    case 'personality': {
      const p = preset >= 0 ? PRESETS[preset] : null;
      top = guide({ line: p ? `“${p.sample}”` : `What should ${pet} be like? Tap one and I’ll show you.`, expr: p?.expr ?? 'thinking', size: 140 });
      content = (
        <>
          <View style={{ gap: 10 }}>
            {PRESETS.map((x, n) => (
              <In key={x.name} delay={180 + n * 80} x={30 * dir} y={0}>
                <Choice
                  title={`${x.emoji}  ${x.name}`}
                  subtitle={x.blurb}
                  active={preset === n}
                  onPress={() => {
                    tap(Haptics.ImpactFeedbackStyle.Medium);
                    setPreset(n);
                    say(`“${x.sample}”`, x.react);
                  }}
                />
              </In>
            ))}
          </View>
          {p ? (
            <In key={p.name} y={8}>
              <Tap onPress={() => speak(p.sample, { force: true })} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: t.cardAlt }}>
                <Icon name="speaker" size={18} color={t.text} />
                <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>Hear {p.name} {pet}</Text>
              </Tap>
            </In>
          ) : (
            <Tip delay={600}>You can change this any time in Settings.</Tip>
          )}
        </>
      );
      cta = <Button label={p ? `${p.name} it is` : 'Pick one'} onPress={next} disabled={!p} />;
      break;
    }
    case 'checkin': {
      const at = Math.max(0, CHECK_INS.findIndex((c) => c.hour === checkIn));
      const c = CHECK_INS[at];
      top = guide({ line: `When should I check in on you, ${user}?`, expr: 'happy', size: 130 });
      content = (
        <>
          <In delay={180}>
            <Sky at={at} label={c.time} />
          </In>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {CHECK_INS.map((x, n) => (
              <In key={x.hour} delay={260 + n * 60} y={10} style={{ flex: 1 }}>
                <Tap
                  onPress={() => {
                    setCheckIn(x.hour);
                    say(x.line(user), 'nod');
                  }}
                  style={{ paddingVertical: 12, borderRadius: 16, alignItems: 'center', backgroundColor: checkIn === x.hour ? t.accent : t.card, borderWidth: 1, borderColor: checkIn === x.hour ? t.accent : t.border }}
                >
                  <Text style={{ color: checkIn === x.hour ? '#FFFFFF' : t.text, fontSize: 14, fontWeight: '600' }}>{x.label}</Text>
                </Tap>
              </In>
            ))}
          </View>
          <Tip delay={700}>One gentle hello a day. Never naggy, and you can turn it off.</Tip>
        </>
      );
      cta = <Button label={`See you at ${c.time}`} onPress={next} />;
      break;
    }
    case 'ready': {
      const pct = Math.round(models.progress * 100);
      const busy = models.voice === 'downloading' || models.chat === 'downloading';
      const failed = models.voice === 'failed' || models.chat === 'failed';
      const started = busy || models.done || models.progress > 0;
      const tip = TIPS[tipAt];
      top = guide({
            line: models.done ? `All set! I can hear you and think right on your phone now.` : started ? `Setting up my ears and my brain, so I work even offline. Here’s what we’ll do together…` : `One last bit of setup: a one-time download so I can hear you and think right on your phone, even offline.`,
            expr: models.done ? 'happy' : 'thinking',
            size: 140,
          });
      content = (
        <>
          <In delay={180}>
            <Progress pct={models.done ? 100 : pct} started={started} done={models.done} voice={models.voice} chat={models.chat} />
          </In>
          {started && !models.done ? (
            <In key={tipAt} y={12}>
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 16, borderRadius: 20, backgroundColor: t.accentSoft }}>
                <Text style={{ fontSize: 30 }}>{tip.icon}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.h2, { color: t.text }]}>{tip.title}</Text>
                  <Text style={[type.small, { color: t.sub }]}>{tip.body}</Text>
                </View>
              </View>
            </In>
          ) : !started ? (
            <Tip delay={500}>Around half a gigabyte, just once. Wi-Fi is best.</Tip>
          ) : null}
        </>
      );
      const go = () => {
        if (getModelStatus().done) markAnnounced(); // they watched it finish: no need to say it again
        next();
      };
      cta = models.done ? (
        <Button label="Continue" onPress={go} />
      ) : busy ? (
        <Button label="Keep going in the background" onPress={go} />
      ) : (
        <View style={{ gap: 10 }}>
          <Button label={failed ? 'Try again' : 'Download now'} onPress={() => startDownloads()} />
          <Button
            label="Wait for Wi-Fi"
            kind="secondary"
            onPress={() => {
              startDownloads({ wifiOnly: true });
              go();
            }}
          />
        </View>
      );
      break;
    }
    case 'promise': {
      const e: Expression = promised >= 1 ? 'love' : promised > 0.5 ? 'happy' : promised > 0 ? 'surprised' : 'love';
      top = guide({ line: `One last thing, ${user}. I promise to listen, to remember what matters to you, and to keep your memories yours.`, expr: e, size: 210, view: 'full' });
      content = (
        <>
          <In delay={400} style={{ gap: 10 }}>
            {['I’ll listen, without judging', 'I’ll remember what matters to you', 'You can see or delete anything I know'].map((p, n) => (
              <In key={p} delay={500 + n * 140} x={-20} y={0}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: promised >= 1 ? t.good : t.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={promised >= 1 ? 'check' : 'heart'} size={12} color={promised >= 1 ? '#FFFFFF' : t.pop} strokeWidth={3} />
                  </View>
                  <Text style={[type.body, { color: t.text, flex: 1 }]}>{p}</Text>
                </View>
              </In>
            ))}
          </In>
        </>
      );
      cta = (
        <Pressable onPressIn={startHold} onPressOut={endHold} accessibilityRole="button" accessibilityLabel="Hold to pinky promise">
          <View style={{ height: 60, borderRadius: 30, backgroundColor: t.cardAlt, overflow: 'hidden', justifyContent: 'center' }}>
            <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.pop, width: hold.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
            <Text style={{ textAlign: 'center', fontSize: 17, fontWeight: '700', color: promised > 0.5 ? '#FFFFFF' : t.text }}>{promised >= 1 ? 'Promised 🤙' : promised > 0 ? 'Keep holding…' : 'Hold to pinky promise 🤙'}</Text>
          </View>
        </Pressable>
      );
      break;
    }
  }

  const header = (
    <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 8, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      {i > 0 ? <IconTap icon="back" label="Back" onPress={back} /> : <View style={{ width: 44 }} />}
      <Journey count={STEPS.length} at={i} />
      <View style={{ width: 44 }} />
    </View>
  );
  const steps = (
    <ScrollView key={step} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 12 }} keyboardShouldPersistTaps="handled">
      <In x={50 * dir} y={0}>
        <View style={{ gap: lay.short ? 16 : 22 }}>
          {lay.wide ? null : top}
          {content}
        </View>
      </In>
    </ScrollView>
  );
  const action = (
    <In key={`cta-${step}`} delay={250} style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16 }}>
      {cta}
    </In>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      {/* both platforms: Expo's Android apps are edge-to-edge, so the window doesn't shrink for the keyboard */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, width: '100%', maxWidth: lay.wide ? 1180 : 560, alignSelf: 'center' }}>
        {header}
        <Reward text={reward.text} k={reward.k} />
        {lay.wide ? (
          // big screens: the character stays put on the left and talks; the step changes on the right
          <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: 24, paddingBottom: 12, gap: 24 }}>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              {top}
              <Burst fire={burst} count={34} spread={lay.guide(300)} />
            </View>
            <View style={{ width: lay.side, justifyContent: 'center' }}>
              <View style={{ flex: 1, maxHeight: 700, borderRadius: 32, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, paddingVertical: 16 }}>
                {steps}
                {action}
              </View>
            </View>
          </View>
        ) : (
          <>
            {steps}
            {action}
            <Burst fire={burst} count={26} spread={170} style={{ bottom: undefined, height: 220 }} />
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------------------------
/** The dice next to the name field: it rolls when tapped. */
function Dice({ onRoll }: { onRoll: () => void }) {
  const t = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel="Surprise me with a name"
      onPress={() => {
        v.setValue(0);
        Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.6)), useNativeDriver: ND }).start();
        onRoll();
      }}
      style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: t.cardAlt, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <Icon name="dice" size={26} color={t.text} />
      </Animated.View>
    </Tap>
  );
}

/** The download bar, with a sheen while it runs and the two parts as milestones on it. */
function Progress({ pct, started, done, voice, chat }: { pct: number; started: boolean; done: boolean; voice: string; chat: string }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const v = useRef(new Animated.Value(pct)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: pct, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [pct, v]);
  const part = (icon: string, label: string, s: string) => (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ fontSize: 18, opacity: s === 'ready' ? 1 : 0.55 }}>{icon}</Text>
      <View>
        <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color: s === 'ready' ? t.good : s === 'failed' ? t.danger : t.sub, fontSize: 13 }}>{s === 'ready' ? 'Ready' : s === 'downloading' ? 'Downloading…' : s === 'failed' ? 'Didn’t finish' : 'Waiting'}</Text>
      </View>
    </View>
  );
  return (
    <View style={{ gap: 14, padding: 18, borderRadius: 22, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ color: t.text, fontSize: 34, fontWeight: '700', letterSpacing: -1 }}>{done ? '100%' : started ? `${pct}%` : '0%'}</Text>
        <Text style={{ color: done ? t.good : t.sub, fontSize: 14, fontWeight: '600' }}>{done ? 'All set ✨' : started ? 'Getting ready' : 'Not started'}</Text>
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 12, borderRadius: 6, backgroundColor: t.cardAlt, overflow: 'hidden' }}>
        <Animated.View style={{ height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: done ? t.good : t.pop, width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }}>
          {started && !done ? <Shimmer width={w} /> : null}
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {part('👂', 'Ears', voice)}
        {part('🧠', 'Brain', chat)}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
/** The end of the journey: confetti, everything they made, and the way in. */
function Finale({ avatar, user, pet, preset, checkIn, onGo }: { avatar: Avatar; user: string; pet: string; preset: (typeof PRESETS)[number]; checkIn: (typeof CHECK_INS)[number]; onGo: () => void }) {
  const t = useTheme();
  const lay = useLayout();
  const [fire, setFire] = useState(Date.now());
  const [react, setReact] = useState<Reaction>({ kind: 'cheer', key: 1 });
  const bond = useRef(new Animated.Value(0)).current;
  // where the +10 for meeting (given on the way in) takes them
  const [lvl] = useState(() => bondLevel(getState().bondXp + 10));
  useEffect(() => {
    success();
    const a = setTimeout(() => setFire(Date.now()), 700);
    const b = setTimeout(() => setReact({ kind: 'love', key: Date.now() }), 1800);
    Animated.timing(bond, { toValue: 1, duration: 1400, delay: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => tap(Haptics.ImpactFeedbackStyle.Medium));
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [bond]);
  const items: [string, string, string][] = [
    ['🧑', pet, 'your companion'],
    [preset.emoji, preset.name, 'personality'],
    ['⏰', checkIn.time, 'daily check-in'],
    ['🔒', 'Private', 'memories stay yours'],
  ];
  const hero = (
        <View>
          <Guide avatar={avatar} expression="love" line={`Welcome home, ${user}. I’m so glad you’re here.`} react={react} size={lay.wide ? lay.guide(300) : lay.guide(200)} view="full" halo="#FFE1EC" />
          <Burst fire={fire} count={34} spread={lay.wide ? 320 : 200} />
        </View>
  );
  const details = (
    <>
        <In delay={500} style={{ gap: 6 }}>
          <Text style={[type.title, { color: t.text, textAlign: 'center' }]}>You and {pet} 💗</Text>
          <Text style={[type.body, { color: t.sub, textAlign: 'center' }]}>This is the start of something good.</Text>
        </In>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {items.map(([e, title, sub], n) => (
            <In key={sub} delay={800 + n * 130} style={{ width: '48%', flexGrow: 1 }}>
              <View style={{ padding: 14, borderRadius: 18, backgroundColor: t.card, borderWidth: 1, borderColor: t.border, gap: 4 }}>
                <Text style={{ fontSize: 22 }}>{e}</Text>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={{ color: t.sub, fontSize: 13 }}>{sub}</Text>
              </View>
            </In>
          ))}
        </View>
        <In delay={1300} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: t.text, fontSize: 14, fontWeight: '600' }}>Friendship</Text>
            <Text style={{ color: t.pop, fontSize: 14, fontWeight: '700' }}>{lvl.name} · +10</Text>
          </View>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: t.cardAlt, overflow: 'hidden' }}>
            <Animated.View style={{ height: 10, borderRadius: 5, backgroundColor: t.pop, width: bond.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${Math.max(6, Math.round(lvl.progress * 100))}%`] }) }} />
          </View>
          <Text style={[type.small, { color: t.sub }]}>Talk, share and check in to grow closer.</Text>
        </In>
        <In delay={1600}>
          <Button label={`Start with ${pet}`} onPress={onGo} />
        </In>
    </>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      {lay.wide ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 32, padding: 32, width: '100%', maxWidth: 1180, alignSelf: 'center' }}>
          <View style={{ flex: 1, alignItems: 'center' }}>{hero}</View>
          <ScrollView style={{ width: lay.side, flexGrow: 0 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 20, paddingVertical: 12 }}>
            {details}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: lay.short ? 16 : 20, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          {hero}
          {details}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
