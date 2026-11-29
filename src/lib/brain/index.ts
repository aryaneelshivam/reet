import { extractHeuristic, type Extraction } from '../extract';
import { applyExtraction, markFollowUps, openFollowUps } from '../journal';
import { noticing } from '../learned';
import { buildContext, buildPersona, expressionFor, sharesWords } from '../persona';
import { detectCrisis } from '../safety';
import { addBond, capped, getState, setState, uid } from '../store';
import { executeTool } from '../tools/actions';
import { parseCommand } from '../tools/registry';
import type { ActionResult, ChatMessage, Expression, MoodEntry } from '../types';
import { chatCloud, cloudInfo, extractCloud, summarizeCloud } from './cloud';

/**
 * Every reply comes from Claude (Sonnet 5.5) through the companion server; there is no model on
 * the phone. When the server can't be reached, or has no Claude key, the companion says so plainly
 * instead of inventing a reply. Phone commands are recognised by a rule-based parser on the phone,
 * so reminders, calls, messages and the rest still work without the internet.
 */
export type CloudState = 'ok' | 'unreachable' | 'no-key' | 'no-server';

let healthCache: { url: string; state: CloudState; at: number } | null = null;

export async function cloudState(): Promise<CloudState> {
  const { serverUrl } = getState().settings;
  if (!serverUrl) return 'no-server';
  if (healthCache && healthCache.url === serverUrl && Date.now() - healthCache.at < (healthCache.state === 'ok' ? 60e3 : 15e3)) return healthCache.state;
  const info = await cloudInfo(serverUrl);
  const state: CloudState = !info.ok ? 'unreachable' : !info.chat ? 'no-key' : 'ok';
  healthCache = { url: serverUrl, state, at: Date.now() };
  return state;
}

/** What the companion says when Claude can't answer. */
function cantReply(state: CloudState): string {
  if (state === 'no-key') return "I can't think of a proper reply right now: the Claude key is not set on the companion server. Reminders, calls and messages still work, just ask.";
  if (state === 'no-server') return "I'm not connected to my companion server yet, so I can't reply properly. Reminders, calls and messages still work, just ask.";
  return "I can't reach the internet right now, so I can't reply properly. I'm still here: reminders, calls and messages work, and I'll be back to chatting once you're online.";
}

function pushMessage(m: Omit<ChatMessage, 'id' | 'at'>) {
  setState((s) => ({ chat: capped([...s.chat, { ...m, id: uid(), at: Date.now() }], 400) }));
}

function history(): { role: 'user' | 'assistant'; content: string }[] {
  const msgs = getState()
    .chat.slice(-KEEP)
    .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('assistant' as const), content: m.text }));
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  return msgs;
}

/** recent messages sent word for word; older ones live on in the story summary */
const KEEP = 16;
let summarizing = false;

/**
 * Once enough older messages pile up, folds them into the running "story so far" (cloud only, in
 * the background), so the companion remembers past conversations, not just the last few lines.
 */
async function maybeSummarize() {
  const s = getState();
  if (summarizing || !s.settings.serverUrl) return;
  const fresh = s.chat.filter((m) => m.at > s.story.upTo);
  if (fresh.length < KEEP + 20) return;
  const chunk = fresh.slice(0, Math.min(fresh.length - KEEP, 120));
  summarizing = true;
  try {
    const summary = await summarizeCloud(s.settings.serverUrl, {
      previous: s.story.summary,
      user: s.user.name || 'the user',
      companion: s.character.name,
      messages: chunk.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text, at: new Date(m.at).toISOString().slice(0, 16) })),
    });
    if (summary.trim()) setState(() => ({ story: { summary: summary.trim(), upTo: chunk[chunk.length - 1].at, updatedAt: Date.now() } }));
  } catch {
    // try again after a later turn
  } finally {
    summarizing = false;
  }
}

export interface TurnResult {
  reply: string;
  expression: Expression;
  action?: ActionResult;
  crisis: boolean;
  /** where the reply came from: Claude, a phone command, or a notice that Claude was unavailable */
  brain: 'cloud' | 'tools' | 'unavailable';
}

/** One conversational turn: commands first, then conversation with ambient logging. */
export async function handleUtterance(text: string, source: MoodEntry['source'] = 'chat'): Promise<TurnResult> {
  const trimmed = text.trim();
  pushMessage({ role: 'user', text: trimmed });
  const crisis = detectCrisis(trimmed);

  if (!crisis) {
    const call = parseCommand(trimmed);
    if (call) {
      const action = await executeTool(call);
      const reply = action.ok ? `${action.summary}${getState().character.personality.playfulness > 0.6 ? ' ✨' : '.'}` : `${action.summary}.`;
      pushMessage({ role: 'companion', text: reply, action });
      addBond(2);
      return { reply, expression: action.ok ? 'happy' : 'thinking', action, crisis, brain: 'tools' };
    }
  }

  const s = getState();
  const heuristic = extractHeuristic(trimmed, s.people);
  // sounds like something worth remembering: the memory toast says "Remembering…" while the reply
  // (and the cloud's closer read of it) comes back
  if (s.settings.ambientLogging && (heuristic.people.length || heuristic.dates.length || heuristic.memories.length || heuristic.followUps?.length)) noticing();
  const context = buildContext(s, trimmed);
  const open = openFollowUps(s);
  const previous = [...s.chat].reverse().find((m) => m.role === 'companion')?.text;
  const state = await cloudState();
  let reply = '';
  let ex: Extraction = heuristic;

  if (state === 'ok') {
    try {
      const [r, cloudEx] = await Promise.all([
        chatCloud(s.settings.serverUrl, buildPersona(s), context.text, history()),
        s.settings.ambientLogging
          ? extractCloud(s.settings.serverUrl, trimmed, s.people.map((p) => p.name), {
              previous,
              openFollowUps: open.map((f) => `${f.text}${f.date ? ` (${f.date})` : ''}`),
            }).catch(() => heuristic)
          : Promise.resolve(heuristic),
      ]);
      reply = r;
      ex = cloudEx;
    } catch {
      healthCache = null;
    }
  }
  const brain: TurnResult['brain'] = reply ? 'cloud' : 'unavailable';
  if (!reply) reply = cantReply(state === 'ok' ? 'unreachable' : state);

  applyExtraction(ex, source, open);
  // a follow-up it just brought up isn't raised again for a couple of days
  markFollowUps(
    context.askAbout.filter((f) => brain === 'cloud' && sharesWords(f.text, reply)).map((f) => f.id),
    { askedAt: Date.now() },
  );
  pushMessage({ role: 'companion', text: reply });
  addBond(1);
  if (brain === 'cloud') void maybeSummarize();
  return { reply, expression: crisis ? 'concerned' : expressionFor(ex.mood?.mood), crisis, brain };
}
