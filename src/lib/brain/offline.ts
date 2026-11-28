import type { Extraction } from '../extract';
import type { AppState, Mood } from '../types';

const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

const EMPATHY: Record<Mood, string[]> = {
  joyful: ['That makes me so happy to hear!', 'Yay! I love this for you.', "You're glowing, I can tell!"],
  content: ['That sounds really nice.', "I'm glad today's been kind to you.", 'Love that.'],
  calm: ['That sounds peaceful.', 'Mm, calm days are precious.', "I'm glad you've found a quiet moment."],
  neutral: ['I hear you.', 'Okay, got it.', 'Thanks for telling me.'],
  tired: ["Oof, sounds like you're running on empty.", 'You deserve some rest.', 'Tired days are hard. Be gentle with yourself.'],
  anxious: ["That sounds stressful. I'm right here.", "It makes sense you'd feel on edge.", "Let's take this one small step at a time."],
  lonely: ["I'm really glad you talked to me. You're not alone right now.", "Loneliness is heavy. I'm here with you.", "I'm here, and I'm listening."],
  sad: ["I'm sorry. That sounds really hard.", "Thank you for telling me. I'm here.", "That hurts. It's okay to feel this."],
  angry: ['That would frustrate me too.', 'Ugh, that sounds maddening.', "You've got every right to be annoyed."],
};

const FOLLOW_UP: Record<Mood, string[]> = {
  joyful: ['What was the best bit?', 'Tell me everything!'],
  content: ['What made it good?', 'Anything you want to remember about today?'],
  calm: ['What helped you feel this way?'],
  neutral: ["What's on your mind?", 'How are you feeling, really?'],
  tired: ['Did you get to rest at all today?', 'Want me to remind you to wind down early tonight?'],
  anxious: ['Want to do a slow breath with me?', "What's the part that worries you most?"],
  lonely: ['Is there someone you could call today? I can help.', 'Want to tell me about your day?'],
  sad: ['Do you want to talk about it, or would a distraction help?', 'What do you need most right now?'],
  angry: ['What happened?', 'Want to vent? I can just listen.'],
};

/** Rule-based replies so the companion always answers, even with no network and no models. */
export function offlineReply(text: string, ex: Extraction, s: AppState): string {
  const t = text.toLowerCase();
  const name = s.user.name || 'friend';
  const playful = s.character.personality.playfulness > 0.6;

  if (/^(hi|hey|hello|yo|hiya|good (morning|evening|afternoon))\b/.test(t)) {
    const lastMood = s.moods[s.moods.length - 1];
    return lastMood && Date.now() - lastMood.at < 86400e3 && ['sad', 'lonely', 'anxious'].includes(lastMood.mood)
      ? `Hi ${name}. I've been thinking about you since yesterday. How are you holding up?`
      : pick([`Hi ${name}! I missed you.`, `Hey you! How's your day going?`, `${playful ? 'Ooh, ' : ''}hello ${name}! What's new?`]);
  }
  if (/\b(thank(s| you)|appreciate)\b/.test(t)) return pick(["Anytime. That's what friends are for.", "Of course! I'm always here.", 'Aw, you’re welcome.']);
  if (/\b(who are you|what are you|are you (real|human|a robot|an ai))\b/.test(t))
    return `I'm ${s.character.name}, your AI companion. Not a human, but I really do pay attention, and I remember what matters to you.`;
  if (/\b(bored|nothing to do)\b/.test(t)) return pick(['Want to do a breathing minute together, or tell me about something you love?', 'Let’s fix that! Tell me about the best meal you’ve ever had.']);
  if (/\b(good ?night|going to (bed|sleep))\b/.test(t)) return pick([`Goodnight, ${name}. Sleep well. I'll be here tomorrow.`, 'Sweet dreams! Thank you for today.']);

  const parts: string[] = [];
  if (ex.mood) parts.push(pick(EMPATHY[ex.mood.mood]));
  const person = ex.people[0];
  if (person) {
    const known = s.people.find((p) => p.name.toLowerCase() === person.name.toLowerCase());
    parts.push(known && known.mentions > 1 ? `How's ${person.name} doing these days?` : `Tell me about ${person.name}. I'd love to know them better.`);
  } else if (ex.dates[0]) {
    parts.push(`I've saved ${ex.dates[0].title}. I'll make sure we remember it.`);
  } else if (ex.habits[0]) {
    parts.push(pick([`Nice, ${ex.habits[0].toLowerCase()} logged!`, `Look at you go! That's another day of ${ex.habits[0].toLowerCase()}.`]));
  } else if (ex.mood) {
    parts.push(pick(FOLLOW_UP[ex.mood.mood]));
  } else if (ex.memories[0]) {
    parts.push(pick(["I'll keep that in mind.", 'Noted, I like learning about you.']) + ' ' + pick(['What else?', 'Tell me more?']));
  } else {
    parts.push(pick(['Mm, tell me more.', "I'm listening.", 'How does that make you feel?', 'And then what happened?']));
  }
  return parts.join(' ');
}
