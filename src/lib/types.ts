import type { Avatar } from '../components/buddy/avatar';

export type Mood =
  | 'joyful'
  | 'content'
  | 'calm'
  | 'neutral'
  | 'tired'
  | 'anxious'
  | 'sad'
  | 'angry'
  | 'lonely';

export type Expression =
  | 'happy'
  | 'neutral'
  | 'sad'
  | 'surprised'
  | 'sleepy'
  | 'love'
  | 'thinking'
  | 'concerned';

export interface MoodEntry {
  id: string;
  at: number;
  mood: Mood;
  /** 1 (faint) .. 5 (strong) */
  intensity: number;
  note?: string;
  source: 'chat' | 'voice' | 'checkin' | 'capture';
}

export type MemoryKind = 'fact' | 'preference' | 'event' | 'feeling' | 'goal';

export interface Memory {
  id: string;
  text: string;
  kind: MemoryKind;
  createdAt: number;
  /** Pinned memories are always included in the companion's context. */
  pinned: boolean;
  /** 'auto' = the companion noticed it; 'user' = the user told it to remember. */
  source: 'auto' | 'user';
  personIds?: string[];
}

export interface Person {
  id: string;
  name: string;
  relation?: string;
  notes: string[];
  /** Running average of how the user feels when this person comes up, -1..1 */
  sentiment: number;
  mentions: number;
  lastMentioned: number;
  phone?: string;
}

export interface ImportantDate {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  recurring: boolean;
  kind: 'birthday' | 'anniversary' | 'milestone' | 'event';
  personId?: string;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  /** Days logged, YYYY-MM-DD */
  log: string[];
  /** true when the companion spotted the habit in conversation rather than the user creating it */
  observed: boolean;
}

export interface Task {
  id: string;
  text: string;
  due?: number;
  done: boolean;
  createdAt: number;
  notificationId?: string;
}

export interface Note {
  id: string;
  text: string;
  createdAt: number;
  /** 'journal' = dictated with the dictation screen */
  kind: 'note' | 'thought' | 'journal';
  /** a short title (dictated notes get one from their first words; editable) */
  title?: string;
  updatedAt?: number;
  /** how it felt, read from the words */
  mood?: Mood;
}

export interface ActionResult {
  tool: string;
  ok: boolean;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'companion';
  text: string;
  at: number;
  action?: ActionResult;
}

/** Something the user has coming up that a friend would ask about afterwards ("How did the interview go?"). */
export interface FollowUp {
  id: string;
  /** third person, e.g. "Job interview at the bank" */
  text: string;
  /** YYYY-MM-DD when it happens, if known */
  date?: string;
  createdAt: number;
  /** when the companion last brought it up */
  askedAt?: number;
  done: boolean;
}

/** The running summary of past conversations, so the companion remembers more than the last few messages. */
export interface Story {
  summary: string;
  /** chat messages up to (and including) this time are covered by the summary */
  upTo: number;
  updatedAt: number;
}

export interface Experience {
  id: string;
  kind: 'breathing' | 'pet' | 'checkin' | 'milestone' | 'story' | 'gratitude';
  title: string;
  at: number;
  emoji: string;
}

export interface Thought {
  id: string;
  text: string;
  at: number;
  seen: boolean;
  reason: string;
}


export interface Personality {
  /** 0 calm .. 1 playful */
  playfulness: number;
  /** 0 gentle .. 1 direct */
  directness: number;
  /** 0 quiet .. 1 chatty */
  chattiness: number;
  /** 0 grounded .. 1 curious */
  curiosity: number;
}

/** How close the camera is on a People character: whole body, or head and neck. */
export type CharacterView = 'full' | 'close';

export interface CharacterConfig {
  name: string;
  /** the companion's look, built in the Create Avatar editor */
  avatar: Avatar;
  /** full body or close-up (toggle on the home screen) */
  view: CharacterView;
  personality: Personality;
  /** rate: pace (0.95 = normal). voiceId: a device voice. cloudVoiceId: a natural (server) voice. pitch is a legacy hint. */
  voice: { pitch: number; rate: number; voiceId?: string; cloudVoiceId?: string };
}

export type CompanionRole = 'listener' | 'memory' | 'habits' | 'moods' | 'company' | 'organiser';

export interface UserProfile {
  name: string;
  roles: CompanionRole[];
  /** Hour of day (0-23) for the daily check-in */
  checkInHour: number;
  metAt: number;
}

/** Replies always come from Claude through the companion server (kept as a field for older saves). */
export type BrainMode = 'cloud';

export interface Settings {
  brain: BrainMode;
  /** URL of the companion server (see /server). Empty = no cloud brain. */
  serverUrl: string;
  /** set once the address has been settled (moved to the hosted server, or picked in Settings) */
  serverChosen?: boolean;
  proactive: boolean;
  voiceReplies: boolean;
  ambientLogging: boolean;
  quietStart: number;
  quietEnd: number;
}

export interface AppState {
  version: 1;
  onboarded: boolean;
  bondXp: number;
  character: CharacterConfig;
  user: UserProfile;
  moods: MoodEntry[];
  memories: Memory[];
  people: Person[];
  dates: ImportantDate[];
  habits: Habit[];
  tasks: Task[];
  notes: Note[];
  chat: ChatMessage[];
  experiences: Experience[];
  thoughts: Thought[];
  followUps: FollowUp[];
  story: Story;
  settings: Settings;
  lastActiveAt: number;
}
