import { parseWhen, stripWhen } from '../timeparse';

export type ToolName =
  | 'open_app'
  | 'call_contact'
  | 'send_message'
  | 'add_task'
  | 'set_reminder'
  | 'create_event'
  | 'take_note'
  | 'capture_thought'
  | 'log_mood'
  | 'log_habit'
  | 'remember'
  | 'forget';

export interface ToolCall {
  name: ToolName;
  args: Record<string, string>;
}

const clean = (s: string) => s.replace(/^(to|that|about)\s+/i, '').replace(/[.!?]+$/, '').trim();
/** "my maa" -> "maa", "to Ravi on whatsapp" -> "Ravi" */
const who = (s: string) => s.replace(/^(?:to\s+)?(?:my\s+)?/i, '').replace(/\s+(?:on|via|over|through)\s+(?:whats ?app|sms|text)$/i, '').replace(/[.!?,]+$/, '').trim();

/**
 * Deterministic command parser: instant, offline, and the same on every platform. Anything it
 * doesn't recognise is ordinary conversation, answered by Claude.
 */
export function parseCommand(input: string): ToolCall | null {
  const t = input.trim().replace(/^(hey|ok|okay|please|can you|could you|would you)\s+/i, '').replace(/\s*please[.!?]?$/i, '');
  let m: RegExpMatchArray | null;

  if (/^(?:take|click|capture) (?:a |my )?(?:photo|picture|pic|selfie)\b/i.test(t)) return { name: 'open_app', args: { app: 'camera' } };
  if ((m = t.match(/^(?:open|launch|start|go to|show)\s+(?:the\s+|my\s+)?(.+?)(?:\s+app)?[.!?]*$/i))) return { name: 'open_app', args: { app: m[1] } };
  if ((m = t.match(/^(?:call|ring|phone|dial)\s+(.+?)[.!?]*$/i))) return { name: 'call_contact', args: { name: who(m[1]) } };

  // messages: SMS or WhatsApp, with or without the words yet ("text maa", "whatsapp Ravi saying I'm late")
  const via = /whats ?app/i.test(t) ? 'whatsapp' : 'sms';
  const send = '(?:send|write)\\s+(?:an?\\s+)?(?:text|message|msg|sms|whats ?app)(?:\\s+message)?';
  const say = '(?:saying|that says|that|to say|:|,)';
  if (
    (m = t.match(new RegExp(`^(?:text|message|msg|whats ?app|${send}\\s+to)\\s+(.+?)\\s+${say}\\s+(.+)$`, 'i'))) ||
    (m = t.match(new RegExp(`^${send.replace('(?:send|write)', '(?:send|write)')}?\\s*$`, 'i'))) ||
    (m = t.match(new RegExp(`^(?:send|write)\\s+(.+?)\\s+(?:an?\\s+)?(?:text|message|msg|whats ?app)(?:\\s+message)?\\s+${say}\\s+(.+)$`, 'i'))) ||
    (m = t.match(/^tell\s+(.+?)\s+(?:that|to)\s+(.+)$/i))
  )
    if (m[1]) return { name: 'send_message', args: { name: who(m[1]), body: m[2] ?? '', via } };
  if ((m = t.match(new RegExp(`^(?:text|message|msg|whats ?app|${send}\\s+(?:to\\s+)?)\\s*(.+?)[.!?]*$`, 'i'))))
    return { name: 'send_message', args: { name: who(m[1]), body: '', via } };
  if ((m = t.match(/^remind me (?:to |about |that )?(.+)$/i))) {
    const when = parseWhen(m[1]);
    return { name: 'set_reminder', args: { text: clean(stripWhen(m[1])), when: when ? when.toISOString() : '' } };
  }
  if ((m = t.match(/^(?:set (?:a )?reminder|set an alarm)(?: for| to)?\s+(.+)$/i))) {
    const when = parseWhen(m[1]);
    return { name: 'set_reminder', args: { text: clean(stripWhen(m[1])) || 'Reminder', when: when ? when.toISOString() : '' } };
  }
  if ((m = t.match(/^(?:add|put|schedule|create)\s+(?:an?\s+)?(?:event|appointment|meeting)?\s*(.+?)\s+(?:to|in|on) (?:my |the )?calendar(.*)$/i)) ||
      (m = t.match(/^(?:schedule|book)\s+(.+)$/i))) {
    const rest = `${m[1]} ${m[2] ?? ''}`;
    const when = parseWhen(rest);
    return { name: 'create_event', args: { title: clean(stripWhen(m[1])), when: when ? when.toISOString() : '' } };
  }
  if ((m = t.match(/^(?:add|put)\s+(.+?)\s+(?:to|on) (?:my |the )?(?:to-?do|task|shopping)?\s*list[.!?]*$/i)) ||
      (m = t.match(/^(?:add (?:a )?task|new task|todo|to-do)[:\s]+(.+)$/i)))
    return { name: 'add_task', args: { text: clean(m[1]) } };
  if ((m = t.match(/^(?:take a note|note(?: that)?|write (?:this )?down|jot down)[:,\s]+(.+)$/i))) return { name: 'take_note', args: { text: clean(m[1]) } };
  if ((m = t.match(/^(?:remember|don'?t forget)\s+(?:that\s+)?(.+)$/i))) return { name: 'remember', args: { text: clean(m[1]) } };
  if ((m = t.match(/^(?:forget|delete the memory)\s+(?:about\s+|that\s+)?(.+)$/i))) return { name: 'forget', args: { text: clean(m[1]) } };
  if ((m = t.match(/^(?:log|track)\s+(?:my\s+)?mood[:\s]+(?:as\s+)?(\w+)/i))) return { name: 'log_mood', args: { mood: m[1] } };
  if ((m = t.match(/^(?:i (?:just )?did|done|log|mark)\s+(?:my\s+)?(\w[\w\s]{1,24}?)(?:\s+(?:habit|today|as done))?[.!?]*$/i)) && /habit|today|done/i.test(t))
    return { name: 'log_habit', args: { habit: m[1] } };
  if ((m = t.match(/^(?:thought|capture(?: this)?|idea)[:,\s]+(.+)$/i))) return { name: 'capture_thought', args: { text: m[1] } };
  return null;
}
