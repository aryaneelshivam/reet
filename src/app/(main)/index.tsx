import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, FlatList, PanResponder, Platform, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Breathe } from '../../components/Breathe';
import { Drawer, SidePanel } from '../../components/Drawer';
import { Icon, type IconName } from '../../components/icons';
import type { Reaction, ReactionKind } from '../../components/buddy/Buddy';
import { Character } from '../../components/character/Character';
import { type, useTheme } from '../../components/theme';
import { ConversationBar, HoldStatus, TalkButton } from '../../components/TalkButton';
import { HelpCard, IconTap, PulseRing, Tap, toast } from '../../components/ui';
import { handleUtterance } from '../../lib/brain';
import { cloudInfo } from '../../lib/brain/cloud';
import { addExperience, logMood } from '../../lib/journal';
import { greeting, MOOD_META } from '../../lib/persona';
import { markAnnounced, useModelStatus } from '../../lib/models';
import { markThoughtsSeen } from '../../lib/proactive';
import { addBond, bondLevel, capped, getState, setState, uid, useStore } from '../../lib/store';
import type { ChatMessage, Expression, Mood } from '../../lib/types';
import { useVoiceInput } from '../../lib/voice/stt';
import { getVoiceLevel, speak, stopSpeaking } from '../../lib/voice/tts';
import { useConversation } from '../../lib/voice/useConversation';

const CHECKIN_MOODS: Mood[] = ['joyful', 'content', 'calm', 'tired', 'anxious', 'sad', 'lonely'];
/** How the character answers a mood check-in, before it says anything. */
const MOOD_REACTION: Record<Mood, ReactionKind> = {
  joyful: 'cheer',
  content: 'sparkle',
  calm: 'nod',
  neutral: 'nod',
  tired: 'yawn',
  anxious: 'comfort',
  sad: 'comfort',
  angry: 'comfort',
  lonely: 'comfort',
};
const ND = Platform.OS !== 'web';
/** the home screen's top and bottom bars: no wider than this, centred */
const BAR_MAX = 880;
/** The character waves hello once each time the app is opened. */
let greetedThisSession = false;

export default function Together() {
  const t = useTheme();
  const character = useStore((s) => s.character);
  const chat = useStore((s) => s.chat);
  const bondXp = useStore((s) => s.bondXp);
  const thoughts = useStore((s) => s.thoughts);
  const bond = bondLevel(bondXp);

  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [expression, setExpression] = useState<Expression>('happy');
  const [talking, setTalking] = useState(false);
  const [crisis, setCrisis] = useState(false);
  const [breathing, setBreathing] = useState(false);
  const [pets, setPets] = useState(0);
  const voice = useVoiceInput();
  // Talking: hold to talk (let go to send), or lock into a hands-free conversation.
  const talkFlow = useConversation(voice, (heard, handsFree) => send(heard, 'voice', { force: handsFree }), {
    onMissed: () => toast('I didn’t catch that. Hold, talk, then let go', 'mic', 'light'),
  });
  const talkRef = useRef(talkFlow);
  talkRef.current = talkFlow;
  // leaving this screen (menu, a page, a sheet) ends a hands-free conversation
  useFocusEffect(useCallback(() => () => talkRef.current.unlock(), []));
  const busyRef = useRef(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Character-only by default. Swipe up (or the screen-reader action) opens the chat panel.
  const [expanded, setExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  // when the chat opens: is Claude reachable?
  const serverUrl = useStore((s) => s.settings.serverUrl);
  const [replyNote, setReplyNote] = useState<string>();
  useEffect(() => {
    if (!expanded) return;
    if (!serverUrl) return setReplyNote('No companion server set · replies unavailable');
    cloudInfo(serverUrl).then((i) => setReplyNote(!i.ok ? 'Can’t reach Claude · check your internet' : !i.chat ? 'Claude key not set on the server' : undefined));
  }, [expanded, serverUrl]);
  const closeChat = useCallback(() => setExpanded(false), []);
  const [react, setReact] = useState<Reaction>();
  const play = (kind: ReactionKind) => setReact({ kind, key: Date.now() });
  const [openedAt] = useState(Date.now());
  useEffect(() => {
    if (greetedThisSession) return;
    greetedThisSession = true;
    const t = setTimeout(() => play('wave'), 700);
    return () => clearTimeout(t);
  }, []);
  const [statusOpen, setStatusOpen] = useState(false);
  // light sky by day needs dark icons; dusk and night need white ones
  const ink = t.text;

  // First visit after onboarding: say hello out loud, since nothing is written on screen.
  useEffect(() => {
    const c = getState().chat;
    if (c.length === 1 && c[0].id === 'hello') say(c[0].text, 'happy');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The one-time voice download finished in the background: say so, once.
  const models = useModelStatus();
  useEffect(() => {
    // wait until the saved state is read, or it would announce again on every launch
    if (!models.loaded || !models.done || models.announced) return;
    markAnnounced();
    const line = `Good news, ${getState().user.name || 'friend'}! I'm all set now. Hold me and talk any time, I can hear you.`;
    setState((s) => ({ chat: capped([...s.chat, { id: uid(), role: 'companion', text: line, at: Date.now() }], 400) }));
    play('cheer');
    say(line, 'happy');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models.loaded, models.done, models.announced]);

  // With no text on screen, problems are spoken.
  useEffect(() => {
    if (voice.error && !expanded) say(voice.error, 'concerned');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.error]);

  const swipe = useRef(
    PanResponder.create({
      // an upward swipe opens the chat
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 14 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (g.dy < -50) setExpanded(true);
      },
    }),
  ).current;

  const thought = [...thoughts].reverse().find((x) => !x.seen);

  useEffect(() => {
    if (thought) setExpression('thinking');
  }, [thought?.id]);

  /** Speaks a line with the matching face; resolves when it has finished (or was cut short). */
  const say = (line: string, expr: Expression, o: { force?: boolean } = {}) =>
    new Promise<void>((resolve) => {
      setExpression(expr);
      speak(line, {
        force: o.force,
        mood: expr,
        onStart: () => setTalking(true),
        onDone: () => {
          setTalking(false);
          resolve();
        },
      });
    });

  /** One turn: the reply is written to the chat, then spoken. Resolves once it has been said. */
  const send = async (raw: string, source: 'chat' | 'voice' = 'chat', o: { force?: boolean } = {}) => {
    const msg = raw.trim();
    if (!msg || busyRef.current) return;
    setText('');
    play('nod');
    busyRef.current = true;
    setBusy(true);
    setExpression('thinking');
    stopSpeaking();
    markThoughtsSeen();
    let r: Awaited<ReturnType<typeof handleUtterance>> | undefined;
    try {
      r = await handleUtterance(msg, source);
      if (r.crisis) setCrisis(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
    if (r) await say(r.reply, r.expression, o);
  };

  /** The character shows its own reaction to the touch (see Buddy); this keeps count. */
  const pet = () => {
    const n = pets + 1;
    setPets(n);
    addBond(1);
    if (n === 5) {
      addExperience('pet', `${character.name} got lots of pats`, '🫳');
      say(['Hehe, that tickles!', 'More pats please!', 'I feel so loved.'][Math.floor(Math.random() * 3)], 'love');
    }
  };

  const replyToThought = () => {
    if (!thought) return;
    setState((s) => ({ chat: capped([...s.chat, { id: uid(), role: 'companion', text: thought.text, at: thought.at }], 400) }));
    markThoughtsSeen();
    say(thought.text, 'happy');
  };

  const checkIn = (m: Mood) => {
    play(MOOD_REACTION[m]);
    logMood(m, 3, 'checkin');
    addExperience('checkin', `Checked in feeling ${MOOD_META[m].label.toLowerCase()}`, MOOD_META[m].emoji);
    addBond(2);
    const replies: Record<Mood, string> = {
      joyful: "Yay! Your happiness is contagious. What's the good news?",
      content: "That's lovely. I'm glad.",
      calm: 'Mm, calm is nice. Let’s keep it that way.',
      neutral: "Okay. I'm here if anything comes up.",
      tired: 'You’ve been working hard. Want a reminder to rest early tonight?',
      anxious: 'I’m right here. Want to breathe with me for a minute?',
      sad: "I'm sorry you're feeling low. Do you want to tell me about it?",
      angry: "Ugh. Want to vent? I'm all ears.",
      lonely: "I'm really glad you told me. You're not alone right now. Want to chat, or call someone you love?",
    };
    const line = replies[m];
    setState((s) => ({ chat: capped([...s.chat, { id: uid(), role: 'companion', text: line, at: Date.now() }], 400) }));
    say(line, m === 'sad' || m === 'lonely' ? 'sad' : m === 'anxious' ? 'concerned' : 'happy');
  };

  /** The character's long press: hold to talk. */
  const holdCharacter = () => talkFlow.holdStart();
  /** Hands-free bar tapped: cut the reply short, or end your turn now. */
  const tapBar = () => (talking ? stopSpeaking() : talkFlow.endTurnNow());

  const visible = chat.slice(-40);

  /**
   * Tap: in a hands-free conversation, interrupt it (or end your turn); otherwise share an
   * unprompted thought if there is one; otherwise it's a pat.
   */
  const onCharacterTap = () => {
    if (talkFlow.mode === 'locked') return void tapBar();
    if (talkFlow.mode === 'hold') return;
    if (thought) return replyToThought();
    pet();
  };
  const listenLevel = talkFlow.phase === 'listening' && voice.state === 'listening' ? Math.max(0.01, voice.level) : 0;
  const face: Expression = busy || talkFlow.phase === 'transcribing' ? 'thinking' : expression;

  // The character fills the screen; the chat is a drawer that rises over it (swipe up, or the chat icon).
  // wide screens (desktop, tablets in landscape): the chat is a panel on the right instead of a drawer
  const wide = width >= 900;
  const PANEL = Math.min(440, Math.round(width * 0.36));
  const homeW = wide && expanded ? width - PANEL : width;
  const size = Math.min(homeW, height * 0.7);
  const firstSnap = 0.5;
  // with the drawer at half height, the character moves up into the space above it and shrinks to fit
  const lift = (height * firstSnap) / 2;
  const fit = Math.min(0.9, (height * (1 - firstSnap) - insets.top - 16) / size);
  const home = (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }} {...swipe.panHandlers}>
      <View
        accessible
        accessibilityLabel={`${character.name}. Tap to say hi, hold to talk, swipe up for chat. Magic tap for a hands-free conversation.`}
        accessibilityActions={[{ name: 'activate' }, { name: 'longpress' }, { name: 'magicTap' }, { name: 'open', label: 'Open chat' }]}
        onAccessibilityAction={(e) => {
          const a = e.nativeEvent.actionName;
          if (a === 'activate') onCharacterTap();
          else if (a === 'longpress' || a === 'magicTap') talkFlow.toggleHandsFree();
          else if (a === 'open') setExpanded(true);
        }}
      >
        <Character
          look={character}
          view={character.view}
          expression={face}
          talking={talking}
          listening={listenLevel}
          size={size}
          react={react}
          onPress={onCharacterTap}
          onLongPress={holdCharacter}
          onLongPressEnd={talkFlow.holdEnd}
          lipSync={getVoiceLevel}
        />
      </View>

      {/* top bar: menu · status · tasks */}
      {/* the bars keep to a comfortable width on big screens instead of the window's far corners */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 0, right: 0, alignItems: 'center', paddingHorizontal: 12 }}>
        <View style={{ width: '100%', maxWidth: BAR_MAX, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon="menu" label="Menu" color={ink} onPress={() => router.push('/menu')} />
          <Pressable
            onPress={() => setStatusOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel={statusOpen ? 'Hide status' : `How ${character.name} is doing`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 40,
              paddingHorizontal: 16,
              borderRadius: 20,
              backgroundColor: statusOpen ? t.accentSoft : 'transparent',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {thought && !statusOpen ? <PulseDot color={t.pop} /> : null}
            <Text style={{ fontSize: 17, fontWeight: '600', color: ink }}>{character.name}</Text>
            <Icon name={statusOpen ? 'chevronUp' : 'chevronDown'} color={t.sub} size={18} strokeWidth={2.4} />
          </Pressable>
          <IconButton icon="checklist" label="To-dos and reminders" color={ink} onPress={() => router.push('/tasks')} />
        </View>
      </View>

      {statusOpen && (
        <StatusPanel
          top={insets.top + 66}
          areaW={homeW}
          onClose={() => setStatusOpen(false)}
          thoughtText={thought?.text}
          onThought={() => {
            replyToThought();
            setStatusOpen(false);
          }}
          onMood={(m) => {
            checkIn(m);
            setStatusOpen(false);
          }}
          onBreathe={() => {
            setStatusOpen(false);
            setBreathing(true);
          }}
        />
      )}

      {/* bottom: helplines if needed, then the hands-free bar or the usual controls */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 14, alignItems: 'center', paddingHorizontal: 12 }}>
        <View style={{ width: '100%', maxWidth: BAR_MAX, gap: 12 }}>
          {crisis ? <HelpCard onClose={() => setCrisis(false)} /> : null}
          {talkFlow.mode === 'hold' ? <HoldStatus phase={talkFlow.phase} /> : null}
          {talkFlow.mode === 'locked' ? (
            <ConversationBar phase={talkFlow.phase} level={voice.level} busy={busy} talking={talking} name={character.name} onTap={tapBar} onEnd={talkFlow.unlock} />
          ) : crisis ? null : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconButton icon="plus" label="Quick capture" color={ink} onPress={() => router.push('/capture')} />
              <View style={{ width: 8 }} />
              <IconButton icon="dictate" label="Dictate a note" color={ink} onPress={() => router.push('/dictate')} />
              <View style={{ width: 8 }} />
              <IconButton
                icon={character.view === 'close' ? 'fullBody' : 'closeUp'}
                label={character.view === 'close' ? 'Show full body' : 'Show close-up'}
                color={ink}
                onPress={() => setState((s) => ({ character: { ...s.character, view: s.character.view === 'close' ? 'full' : 'close' } }))}
              />
              <View style={{ flex: 1 }} />
              <IconButton icon="chat" label="Chat" color={ink} onPress={() => setExpanded(true)} />
              <View style={{ width: 8 }} />
              <TalkButton color={ink} disabled={!voice.available} onHoldStart={talkFlow.holdStart} onHoldEnd={talkFlow.holdEnd} onHoldCancel={talkFlow.holdCancel} onLock={talkFlow.lock} />
            </View>
          )}
        </View>
      </View>
    </View>
  );

  const sheetHeader = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, height: 52 }}>
      <IconTap icon="wind" label="Breathe together" onPress={() => setBreathing(true)} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={[type.h2, { color: t.text }]}>{character.name}</Text>
        <Text style={{ fontSize: 13, color: t.sub }}>{bond.name}</Text>
      </View>
      <IconTap icon="close" label="Close chat" onPress={() => setExpanded(false)} />
    </View>
  );

  const sheetBody = (
    // the drawer keeps this above the keyboard
    <View style={{ flex: 1 }}>
      {replyNote ? (
        <Text style={{ alignSelf: 'center', fontSize: 12, color: t.sub, backgroundColor: t.cardAlt, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden', marginBottom: 4 }}>{replyNote}</Text>
      ) : null}
      {thought && (
        <Pressable onPress={replyToThought} style={{ marginHorizontal: 16, backgroundColor: t.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: t.border, gap: 2 }}>
          <Text style={{ fontSize: 13, color: t.sub }}>{character.name} was thinking</Text>
          <Text style={[type.body, { color: t.text }]}>{thought.text}</Text>
        </Pressable>
      )}

      {crisis && (
        <View style={{ paddingHorizontal: 16 }}>
          <HelpCard onClose={() => setCrisis(false)} />
        </View>
      )}

      {/* conversation */}
      <FlatList
        ref={listRef}
        data={visible}
        keyExtractor={(m) => m.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item, index }) => {
          // messages in a row from the same side form a group: tight spacing, one tail at the end
          const prev = visible[index - 1];
          const next = visible[index + 1];
          const near = (a?: ChatMessage, b?: ChatMessage) => !!a && !!b && a.role === b.role && Math.abs(a.at - b.at) < 5 * 60e3;
          const gapBefore = prev ? item.at - prev.at : Infinity;
          return <Bubble m={item} fresh={item.at > openedAt} first={!near(prev, item)} last={!near(item, next)} stamp={gapBefore > 60 * 60e3 ? item.at : undefined} />;
        }}
        ListFooterComponent={busy ? <Typing /> : undefined}
      />

      {voice.error ? <Text style={[type.small, { color: t.danger, textAlign: 'center' }]}>{voice.error}</Text> : null}

      {/* input, or the hands-free bar */}
      {talkFlow.mode === 'locked' ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12) }}>
          <ConversationBar phase={talkFlow.phase} level={voice.level} busy={busy} talking={talking} name={character.name} onTap={tapBar} onEnd={talkFlow.unlock} />
        </View>
      ) : (
        <View style={{ gap: 8, paddingHorizontal: 12, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 10) }}>
          {talkFlow.mode === 'hold' ? <HoldStatus phase={talkFlow.phase} /> : null}
          {/* one rounded bar: the text, and inside it on the right, send (when typed) or hold-to-talk */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              minHeight: 52,
              paddingLeft: 18,
              paddingRight: 6,
              paddingVertical: 6,
              borderRadius: 26,
              backgroundColor: t.card,
              borderWidth: 1,
              borderColor: focused ? t.faint : t.border,
              shadowColor: '#000',
              shadowOpacity: 0.05,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 2 },
              elevation: 1,
            }}
          >
            <TextInput
              value={text}
              onChangeText={setText}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={() => send(text)}
              onKeyPress={(e) => {
                // web: Enter sends, Shift+Enter starts a new line
                const k = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) {
                  e.preventDefault();
                  send(text);
                }
              }}
              placeholder={talkFlow.mode === 'hold' ? 'Listening…' : `Message ${character.name}`}
              placeholderTextColor={t.sub}
              // one line to start, growing with the text up to about five lines (phones do this on their own)
              rows={1}
              style={[{ flex: 1, minHeight: 40, maxHeight: 128, paddingTop: 9, paddingBottom: 9, fontSize: 17, lineHeight: 22, color: t.text }, WEB_INPUT]}
              multiline
              returnKeyType="send"
              submitBehavior="blurAndSubmit"
            />
            <View style={{ width: 40, height: 40, marginLeft: 6 }}>
              {text.trim() ? (
                <SendButton onPress={() => send(text)} disabled={busy} />
              ) : (
                <TalkButton variant="filled" size={40} disabled={!voice.available} onHoldStart={talkFlow.holdStart} onHoldEnd={talkFlow.holdEnd} onHoldCancel={talkFlow.holdCancel} onLock={talkFlow.lock} />
              )}
            </View>
          </View>
        </View>
      )}
    </View>
  );

  if (wide)
    return (
      <View style={{ flex: 1 }}>
        <SidePanel open={expanded} onClose={closeChat} width={PANEL} header={sheetHeader} content={sheetBody} accessibilityLabel={`Chat with ${character.name}`}>
          {home}
        </SidePanel>
        <Breathe visible={breathing} onClose={() => setBreathing(false)} />
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <Drawer
        open={expanded}
        onClose={closeChat}
        snapPoints={[firstSnap, 0.92]}
        header={sheetHeader}
        content={sheetBody}
        accessibilityLabel={`Chat with ${character.name}`}
        raised={focused}
        backgroundStyle={(p) => ({
          borderRadius: p.interpolate({ inputRange: [0, 1], outputRange: [0, 28], extrapolate: 'clamp' }),
          transform: [{ translateY: p.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -lift, -lift] }) }, { scale: p.interpolate({ inputRange: [0, 1, 2], outputRange: [1, fit, fit * 0.94] }) }],
        })}
      >
        {home}
      </Drawer>
      <Breathe visible={breathing} onClose={() => setBreathing(false)} />
    </View>
  );
}

/** A bare line icon with a generous touch target; pulses while active (the mic while listening). */
function IconButton({ icon, label, onPress, disabled, active, color = '#ffffff' }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; active?: boolean; color?: string }) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      scaleTo={0.84}
      haptic="light"
      style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      {active ? <PulseRing color="#FF6F86" size={48} /> : null}
      <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? '#FF6F86' : 'transparent' }}>
        <Icon name={icon} color={active ? '#ffffff' : color} />
      </View>
    </Tap>
  );
}

/** The "a thought is waiting" dot, gently breathing. */
function PulseDot({ color }: { color: string }) {
  return (
    <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
      <PulseRing color={color} size={8} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

/** Three dots bouncing in a bubble while the companion thinks of a reply. */
function Typing() {
  const t = useTheme();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const loops = dots.map((d, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(d, { toValue: 1, duration: 300, useNativeDriver: ND }),
          Animated.timing(d, { toValue: 0, duration: 300, useNativeDriver: ND }),
          Animated.delay((2 - i) * 150 + 200),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View
      accessibilityLabel="Thinking"
      style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 5, backgroundColor: t.bubbleBot, borderRadius: 20, borderBottomLeftRadius: 6, paddingVertical: 15, paddingHorizontal: 16, marginTop: 8 }}
    >
      {dots.map((d, i) => (
        <Animated.View
          key={i}
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: t.sub,
            opacity: d.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
            transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }],
          }}
        />
      ))}
    </View>
  );
}

/** Drops down from the name: a waiting thought, a one-tap mood check-in, and breathing. */
function StatusPanel({
  top,
  areaW,
  thoughtText,
  onThought,
  onMood,
  onBreathe,
  onClose,
}: {
  top: number;
  areaW: number;
  thoughtText?: string;
  onThought: () => void;
  onMood: (m: Mood) => void;
  onBreathe: () => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const s = getState();
  const bond = bondLevel(s.bondXp);
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, useNativeDriver: ND, speed: 16, bounciness: 6 }).start();
  }, [enter]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top,
        // big screens: a card under the name, not a band across the window
        left: Math.max(16, (areaW - 520) / 2),
        right: Math.max(16, (areaW - 520) / 2),
        borderRadius: 24,
        padding: 18,
        gap: 16,
        backgroundColor: t.card,
        borderWidth: 1,
        borderColor: t.border,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[type.h2, { color: t.text }]}>{greeting(s)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ color: t.sub, fontSize: 13 }}>{bond.name}</Text>
            <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: t.cardAlt, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(bond.progress * 100)}%`, height: 4, backgroundColor: t.accent }} />
            </View>
          </View>
        </View>
        <IconTap icon="close" label="Close" color={t.sub} size={20} onPress={onClose} />
      </View>
      {thoughtText ? (
        <Pressable onPress={onThought} style={{ backgroundColor: t.cardAlt, borderRadius: 16, padding: 14, gap: 2 }}>
          <Text style={{ color: t.sub, fontSize: 13 }}>{s.character.name} was thinking · tap to hear</Text>
          <Text style={{ color: t.text, fontSize: 16, lineHeight: 22 }} numberOfLines={3}>
            {thoughtText}
          </Text>
        </Pressable>
      ) : null}
      <View style={{ gap: 10 }}>
        <Text style={[type.label, { color: t.sub }]}>How are you feeling?</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {CHECKIN_MOODS.map((m) => (
            <Tap key={m} onPress={() => onMood(m)} accessibilityRole="button" accessibilityLabel={`I feel ${MOOD_META[m].label}`} hitSlop={4} scaleTo={0.7} haptic="light">
              <Text style={{ fontSize: 28 }}>{MOOD_META[m].emoji}</Text>
            </Tap>
          ))}
        </View>
      </View>
      <Pressable
        onPress={onBreathe}
        style={({ pressed }) => ({ flexDirection: 'row', gap: 8, height: 48, borderRadius: 24, backgroundColor: t.cardAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
      >
        <Icon name="wind" size={20} color={t.text} />
        <Text style={{ color: t.text, fontWeight: '600', fontSize: 16 }}>Breathe together</Text>
      </Pressable>
    </Animated.View>
  );
}

function Bubble({ m, fresh, first, last, stamp }: { m: ChatMessage; fresh: boolean; first: boolean; last: boolean; stamp?: number }) {
  const t = useTheme();
  const mine = m.role === 'user';
  const enter = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  useEffect(() => {
    if (fresh) Animated.spring(enter, { toValue: 1, useNativeDriver: ND, speed: 16, bounciness: 7 }).start();
  }, [enter, fresh]);
  // big round corners, smaller where bubbles of a group meet, a small tail on the last one
  const R = 22;
  const join = 8;
  const corners = mine ? { borderTopRightRadius: first ? R : join, borderBottomRightRadius: last ? 6 : join } : { borderTopLeftRadius: first ? R : join, borderBottomLeftRadius: last ? 6 : join };
  return (
    <>
      {stamp ? <Text style={{ alignSelf: 'center', fontSize: 12, color: t.sub, marginTop: 14, marginBottom: 6 }}>{when(stamp)}</Text> : null}
      <Animated.View
        style={{
          alignSelf: mine ? 'flex-end' : 'flex-start',
          maxWidth: '80%',
          marginTop: first ? 10 : 3,
          gap: 4,
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
          transformOrigin: mine ? 'right bottom' : 'left bottom',
        }}
      >
        <View style={[{ backgroundColor: mine ? t.bubbleUser : t.bubbleBot, borderRadius: R, paddingVertical: 10, paddingHorizontal: 15 }, corners]}>
          <Text style={{ fontSize: 17, lineHeight: 24, color: mine ? t.bubbleUserText : t.text }}>{m.text}</Text>
        </View>
        {m.action ? (
          <Text style={[type.small, { color: m.action.ok ? t.good : t.warn, paddingHorizontal: 6 }]}>
            {m.action.ok ? '✓' : '!'} {m.action.tool.replace(/_/g, ' ')}
          </Text>
        ) : null}
      </Animated.View>
    </>
  );
}

/** "Today 9:41 pm", "Yesterday 8:02 am", or "Mon 3 Nov, 6:15 pm" */
function when(at: number) {
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400e3);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  return `${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}

/** The round send arrow inside the message bar; it pops in when there's something to send. */
function SendButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, useNativeDriver: ND, speed: 20, bounciness: 10 }).start();
  }, [pop]);
  return (
    <Animated.View style={{ transform: [{ scale: pop }], opacity: pop }}>
      <Tap
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Send"
        scaleTo={0.86}
        haptic="light"
        style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
      >
        <Icon name="arrowUp" color="#FFFFFF" size={20} strokeWidth={2.6} />
      </Tap>
    </Animated.View>
  );
}

/** web: no focus ring inside the message bar (its border shows focus), and the box sizes to its text */
const WEB_INPUT = (Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content', resize: 'none' } : {}) as object;
