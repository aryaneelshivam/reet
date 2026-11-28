import { extractHeuristic, type Extraction } from '../extract';
import { applyExtraction, markFollowUps, openFollowUps } from '../journal';
import { noticing } from '../learned';
import { buildContext, buildPersona, buildSystemPrompt, expressionFor, sharesWords } from '../persona';
import { detectCrisis } from '../safety';
import { addBond, capped, getState, setState, uid } from '../store';
import { parseWhen } from '../timeparse';
import { executeTool } from '../tools/actions';
import { TOOLS, looksLikeCommand, parseCommand, type ToolCall, type ToolName } from '../tools/registry';
import type { ActionResult, ChatMessage, Expression, MoodEntry } from '../types';
import { chatOnDevice, isChatReady, routeToolsOnDevice } from './cactus';
import { chatCloud, cloudInfo, extractCloud, summarizeCloud } from './cloud';
import { offlineReply } from './offline';

export type ActiveBrain = 'cloud' | 'onDevice' | 'offline';

let healthCache: { url: string; ok: boolean; at: number } | null = null;

export async function resolveBrain(): Promise<ActiveBrain> {
  const { brain, serverUrl } = getState().settings;
  if (brain === 'offline') return 'offline';
  const cloudOk = async () => {
    if (!serverUrl) return false;
    if (healthCache && healthCache.url === serverUrl && Date.now() - healthCache.at < 60e3) return healthCache.ok;
    // reachable and with its Claude key set; without the key, replies come from the phone
    const info = await cloudInfo(serverUrl);
    const ok = info.ok && info.chat;
    healthCache = { url: serverUrl, ok, at: Date.now() };
    return ok;
  };
  if (brain === 'cloud') return (await cloudOk()) ? 'cloud' : isChatReady() ? 'onDevice' : 'offline';
  if (brain === 'onDevice') return isChatReady() ? 'onDevice' : 'offline';
  if (await cloudOk()) return 'cloud';
  return isChatReady() ? 'onDevice' : 'offline';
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

const KNOWN_TOOLS = new Set(TOOLS.map((t) => t.name).concat('forget', 'capture_thought'));

async function routeCommand(text: string): Promise<ToolCall | null> {
  const rule = parseCommand(text);
  if (rule) return rule;
  if (!looksLikeCommand(text)) return null;
  try {
    const calls = await routeToolsOnDevice(text, TOOLS);
    const c = calls?.find((x) => KNOWN_TOOLS.has(x.name));
    if (!c) return null;
    const args: Record<string, string> = {};
    for (const [k, v] of Object.entries(c.arguments)) args[k] = String(v);
    // Tool models return "when" as natural language; normalise to ISO for the executors.
    if (args.when) args.when = parseWhen(args.when)?.toISOString() ?? '';
    return { name: c.name as ToolName, args };
  } catch {
    return null;
  }
}

export interface TurnResult {
  reply: string;
  expression: Expression;
  action?: ActionResult;
  crisis: boolean;
  brain: ActiveBrain | 'tools';
}

/** One conversational turn: commands first, then conversation with ambient logging. */
export async function handleUtterance(text: string, source: MoodEntry['source'] = 'chat'): Promise<TurnResult> {
  const trimmed = text.trim();
  pushMessage({ role: 'user', text: trimmed });
  const crisis = detectCrisis(trimmed);

  if (!crisis) {
    const call = await routeCommand(trimmed);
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
  let brain = await resolveBrain();
  let reply = '';
  let ex: Extraction = heuristic;

  try {
    if (brain === 'cloud') {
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
    } else if (brain === 'onDevice') {
      reply = await chatOnDevice(buildSystemPrompt(s, trimmed), history());
    }
  } catch {
    brain = 'offline';
  }
  if (!reply) {
    brain = 'offline';
    reply = offlineReply(trimmed, heuristic, s);
  }

  applyExtraction(ex, source, open);
  // a follow-up it just brought up isn't raised again for a couple of days
  markFollowUps(
    context.askAbout.filter((f) => brain !== 'offline' && sharesWords(f.text, reply)).map((f) => f.id),
    { askedAt: Date.now() },
  );
  pushMessage({ role: 'companion', text: reply });
  addBond(1);
  if (brain === 'cloud') void maybeSummarize();
  return { reply, expression: crisis ? 'concerned' : expressionFor(ex.mood?.mood), crisis, brain };
}
