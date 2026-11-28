import * as Calendar from 'expo-calendar';
import * as IntentLauncher from 'expo-intent-launcher';
import { Contact, ContactField, requestPermissionsAsync as requestContacts } from 'expo-contacts';
import * as Notifications from 'expo-notifications';
import * as SMS from 'expo-sms';
import { Linking, Platform } from 'react-native';
import { addMemory, forgetMemory, logHabit, logMood } from '../journal';
import { capped, getState, setState, uid } from '../store';
import { formatWhen, parseWhen } from '../timeparse';
import type { ActionResult, Mood } from '../types';
import type { ToolCall } from './registry';
import { learned } from '../learned';

/**
 * Opening apps.
 *  - Android: by package name (Samsung, Google and popular Indian apps; the first one installed
 *    wins), or by a system action for things like the camera. The manifest declares launcher
 *    apps (plugins/withLauncherQueries.js) so Android lets us find them.
 *  - iOS: by URL scheme (listed in LSApplicationQueriesSchemes in app.json).
 */
type AppTarget = { android?: string[]; action?: string; ios?: string; url?: string };
const APPS: Record<string, AppTarget> = {
  camera: { action: 'android.media.action.STILL_IMAGE_CAMERA', ios: 'camera' },
  settings: {},
  files: { android: ['com.sec.android.app.myfiles', 'com.google.android.documentsui', 'com.google.android.apps.nbu.files'], ios: 'shareddocuments://' },
  gallery: { android: ['com.sec.android.gallery3d', 'com.google.android.apps.photos', 'com.miui.gallery'], ios: 'photos-redirect://' },
  photos: { android: ['com.google.android.apps.photos', 'com.sec.android.gallery3d'], ios: 'photos-redirect://' },
  messages: { android: ['com.samsung.android.messaging', 'com.google.android.apps.messaging'], url: 'sms:' },
  phone: { android: ['com.samsung.android.dialer', 'com.google.android.dialer'], url: 'tel:' },
  contacts: { android: ['com.samsung.android.app.contacts', 'com.google.android.contacts'] },
  calendar: { android: ['com.samsung.android.calendar', 'com.google.android.calendar'], ios: 'calshow:' },
  clock: { android: ['com.sec.android.app.clockpackage', 'com.google.android.deskclock'], ios: 'clock-alarm:' },
  calculator: { android: ['com.sec.android.app.popupcalculator', 'com.google.android.calculator'] },
  notes: { android: ['com.samsung.android.app.notes', 'com.google.android.keep'], ios: 'mobilenotes://' },
  mail: { android: ['com.google.android.gm', 'com.samsung.android.email.provider'], url: 'mailto:' },
  gmail: { android: ['com.google.android.gm'], ios: 'googlegmail://' },
  chrome: { android: ['com.android.chrome'], ios: 'googlechrome://' },
  browser: { android: ['com.sec.android.app.sbrowser', 'com.android.chrome'], url: 'https://www.google.com' },
  maps: { android: ['com.google.android.apps.maps'], ios: 'maps://' },
  'play store': { android: ['com.android.vending'] },
  'app store': { ios: 'itms-apps://' },
  whatsapp: { android: ['com.whatsapp', 'com.whatsapp.w4b'], ios: 'whatsapp://' },
  instagram: { android: ['com.instagram.android'], ios: 'instagram://' },
  facebook: { android: ['com.facebook.katana'], ios: 'fb://' },
  youtube: { android: ['com.google.android.youtube'], ios: 'youtube://' },
  'youtube music': { android: ['com.google.android.apps.youtube.music'], ios: 'youtubemusic://' },
  spotify: { android: ['com.spotify.music'], ios: 'spotify:' },
  music: { android: ['com.spotify.music', 'com.google.android.apps.youtube.music', 'com.sec.android.app.music'], ios: 'music://' },
  telegram: { android: ['org.telegram.messenger'], ios: 'tg://' },
  snapchat: { android: ['com.snapchat.android'], ios: 'snapchat://' },
  x: { android: ['com.twitter.android'], ios: 'twitter://' },
  twitter: { android: ['com.twitter.android'], ios: 'twitter://' },
  linkedin: { android: ['com.linkedin.android'], ios: 'linkedin://' },
  netflix: { android: ['com.netflix.mediaclient'], ios: 'nflx://' },
  hotstar: { android: ['in.startv.hotstar'], ios: 'hotstar://' },
  'prime video': { android: ['com.amazon.avod.thirdpartyclient'], ios: 'aiv://' },
  amazon: { android: ['in.amazon.mShop.android.shopping', 'com.amazon.mShop.android.shopping'], ios: 'amazon://' },
  flipkart: { android: ['com.flipkart.android'], ios: 'flipkart://' },
  'google pay': { android: ['com.google.android.apps.nbu.paisa.user'], ios: 'gpay://' },
  gpay: { android: ['com.google.android.apps.nbu.paisa.user'], ios: 'gpay://' },
  phonepe: { android: ['com.phonepe.app'], ios: 'phonepe://' },
  paytm: { android: ['net.one97.paytm'], ios: 'paytmmp://' },
  zomato: { android: ['com.application.zomato'], ios: 'zomato://' },
  swiggy: { android: ['in.swiggy.android'], ios: 'swiggy://' },
  uber: { android: ['com.ubercab'], ios: 'uber://' },
  ola: { android: ['com.olacabs.customer'], ios: 'olacabs://' },
  'my jio': { android: ['com.jio.myjio'] },
  truecaller: { android: ['com.truecaller'], ios: 'truecaller://' },
  'google': { android: ['com.google.android.googlequicksearchbox'], url: 'https://www.google.com' },
};
/** what people call them */
const ALIASES: Record<string, string> = {
  'my files': 'files', 'file manager': 'files', 'file': 'files', 'pictures': 'gallery', 'photo gallery': 'gallery', 'sms': 'messages', 'text messages': 'messages', 'message': 'messages',
  dialer: 'phone', 'phone app': 'phone', email: 'mail', 'e-mail': 'mail', alarm: 'clock', alarms: 'clock', 'google chrome': 'chrome', internet: 'browser', 'samsung internet': 'browser',
  'google maps': 'maps', 'playstore': 'play store', insta: 'instagram', fb: 'facebook', yt: 'youtube', 'whats app': 'whatsapp', 'keep': 'notes', 'google keep': 'notes',
  'samsung notes': 'notes', 'disney hotstar': 'hotstar', 'jiohotstar': 'hotstar', 'amazon prime': 'prime video', 'g pay': 'gpay', 'phone pe': 'phonepe', jio: 'my jio', 'selfie': 'camera', 'photo': 'camera',
};

const appKey = (name: string) => {
  const k = name.toLowerCase().replace(/^(the|my)\s+/, '').replace(/\s*app(lication)?$/, '').replace(/[.!?]+$/, '').trim();
  return ALIASES[k] ?? k;
};

async function openApp(name: string): Promise<ActionResult> {
  const key = appKey(name);
  const label = name.replace(/\s*app$/i, '').trim();
  if (key === 'settings') {
    await Linking.openSettings();
    return { tool: 'open_app', ok: true, summary: 'Opened Settings' };
  }
  const target = APPS[key] ?? Object.entries(APPS).find(([k]) => key.includes(k) || k.includes(key))?.[1];
  if (Platform.OS === 'android') {
    if (target?.action) {
      try {
        await IntentLauncher.startActivityAsync(target.action);
        return { tool: 'open_app', ok: true, summary: `Opened ${label}` };
      } catch {}
    }
    for (const pkg of target?.android ?? []) {
      try {
        IntentLauncher.openApplication(pkg);
        return { tool: 'open_app', ok: true, summary: `Opened ${label}` };
      } catch {
        // not installed: try the next one
      }
    }
  }
  const url = Platform.OS === 'ios' ? (target?.ios ?? target?.url) : target?.url;
  if (url) {
    try {
      await Linking.openURL(url);
      return { tool: 'open_app', ok: true, summary: `Opened ${label}` };
    } catch {}
  }
  return { tool: 'open_app', ok: false, summary: target ? `${label} doesn't seem to be installed` : `I couldn't find ${label} on this phone` };
}

async function findPhone(name: string): Promise<{ name: string; phone: string } | null> {
  const local = getState().people.find((p) => p.name.toLowerCase() === name.toLowerCase() || p.relation?.toLowerCase() === name.toLowerCase());
  if (local?.phone) return { name: local.name, phone: local.phone };
  if (Platform.OS === 'web') return null;
  const perm = await requestContacts();
  if (!perm.granted) return null;
  const query = local?.name ?? name;
  const matches = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES] as const, { name: query, limit: 5 });
  const hit = matches.find((c) => c.phones?.some((p) => p.number));
  const num = hit?.phones?.find((p) => p.number)?.number;
  return hit && num ? { name: hit.fullName ?? query, phone: num } : null;
}

async function callContact(name: string): Promise<ActionResult> {
  const c = await findPhone(name);
  if (!c) return { tool: 'call_contact', ok: false, summary: `I couldn't find a number for ${name}` };
  await Linking.openURL(`tel:${c.phone.replace(/[^\d+]/g, '')}`);
  return { tool: 'call_contact', ok: true, summary: `Calling ${c.name}` };
}

/** WhatsApp wants an international number; 10-digit Indian mobiles get +91. */
const intl = (phone: string) => {
  const d = phone.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d.slice(1);
  if (d.startsWith('00')) return d.slice(2);
  if (/^0?\d{10}$/.test(d)) return `91${d.slice(-10)}`;
  return d;
};

/**
 * Opens a message to someone, ready to send (the user taps Send themselves): SMS, or WhatsApp
 * when asked. Without the words yet, it just opens the conversation so they can type.
 */
async function sendMessage(name: string, body = '', via = 'sms'): Promise<ActionResult> {
  const c = await findPhone(name);
  if (!c) return { tool: 'send_message', ok: false, summary: `I couldn't find a number for ${name}` };
  if (/whats/i.test(via)) {
    const n = intl(c.phone);
    const text = body ? `&text=${encodeURIComponent(body)}` : '';
    try {
      await Linking.openURL(`whatsapp://send?phone=${n}${text}`);
    } catch {
      await Linking.openURL(`https://wa.me/${n}${body ? `?text=${encodeURIComponent(body)}` : ''}`);
    }
    return { tool: 'send_message', ok: true, summary: body ? `WhatsApp to ${c.name} is ready to send` : `Opened WhatsApp with ${c.name}` };
  }
  if (await SMS.isAvailableAsync()) {
    await SMS.sendSMSAsync([c.phone], body);
  } else {
    await Linking.openURL(`sms:${c.phone}${body ? `${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(body)}` : ''}`);
  }
  return { tool: 'send_message', ok: true, summary: body ? `Message to ${c.name} is ready to send` : `Opened a message to ${c.name}` };
}

export async function scheduleLocalNotification(title: string, body: string, date: Date): Promise<string | undefined> {
  if (Platform.OS === 'web') return undefined;
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return undefined;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

/** "take my tablets" -> "take your tablets" when the companion repeats it back. */
const toSecondPerson = (s: string) =>
  s.replace(/\b(my|mine|me|I|I'm|myself)\b/g, (w) => ({ my: 'your', mine: 'yours', me: 'you', I: 'you', "I'm": "you're", myself: 'yourself' })[w] ?? w);

async function setReminder(rawText: string, whenIso: string): Promise<ActionResult> {
  const text = toSecondPerson(rawText);
  const when = whenIso ? new Date(whenIso) : parseWhen(text);
  if (!when || isNaN(when.getTime())) {
    addTask(text);
    return { tool: 'set_reminder', ok: true, summary: `Added "${text}" to your list. When should I remind you?` };
  }
  const name = getState().character.name;
  const notificationId = await scheduleLocalNotification(`${name} here 👋`, `Just a nudge: ${text}`, when);
  setState((s) => ({ tasks: capped([...s.tasks, { id: uid(), text, due: when.getTime(), done: false, createdAt: Date.now(), notificationId }], 500) }));
  learned({ kind: 'reminder', detail: `${text}, ${formatWhen(when)}` });
  return { tool: 'set_reminder', ok: true, summary: `I'll remind you to ${text} ${formatWhen(when)}` };
}

function addTask(text: string): ActionResult {
  setState((s) => ({ tasks: capped([...s.tasks, { id: uid(), text, done: false, createdAt: Date.now() }], 500) }));
  learned({ kind: 'task', detail: text });
  return { tool: 'add_task', ok: true, summary: `Added "${text}" to your list` };
}

async function createEvent(title: string, whenIso: string): Promise<ActionResult> {
  const start = whenIso ? new Date(whenIso) : parseWhen(title);
  if (!start || isNaN(start.getTime())) return { tool: 'create_event', ok: false, summary: `When is "${title}"? Tell me a day and time.` };
  if (Platform.OS === 'web') return { tool: 'create_event', ok: false, summary: 'Calendar works in the phone app' };
  const perm = await Calendar.requestCalendarPermissions();
  if (!perm.granted) return { tool: 'create_event', ok: false, summary: 'I need calendar permission for that' };
  const cal =
    Platform.OS === 'ios'
      ? Calendar.getDefaultCalendarSync()
      : (await Calendar.getCalendars()).find((c) => c.allowsModifications && c.isPrimary) ??
        (await Calendar.getCalendars()).find((c) => c.allowsModifications);
  if (!cal) return { tool: 'create_event', ok: false, summary: "I couldn't find a calendar I can write to" };
  await cal.createEvent({ title, startDate: start, endDate: new Date(start.getTime() + 60 * 60e3) });
  return { tool: 'create_event', ok: true, summary: `Added "${title}" to your calendar for ${formatWhen(start)}` };
}

const MOODS: Mood[] = ['joyful', 'content', 'calm', 'neutral', 'tired', 'anxious', 'sad', 'angry', 'lonely'];

export async function executeTool(call: ToolCall): Promise<ActionResult> {
  const a = call.args;
  try {
    switch (call.name) {
      case 'open_app':
        return await openApp(a.app);
      case 'call_contact':
        return await callContact(a.name);
      case 'send_message':
        return await sendMessage(a.name, a.body, a.via);
      case 'set_reminder':
        return await setReminder(a.text, a.when);
      case 'add_task':
        return addTask(a.text);
      case 'create_event':
        return await createEvent(a.title, a.when);
      case 'take_note':
      case 'capture_thought': {
        const kind = call.name === 'take_note' ? 'note' : 'thought';
        setState((s) => ({ notes: capped([...s.notes, { id: uid(), text: a.text, kind, createdAt: Date.now() }], 1000) }));
        return { tool: call.name, ok: true, summary: kind === 'note' ? 'Noted' : 'Thought captured' };
      }
      case 'log_mood': {
        const mood = MOODS.find((m) => a.mood?.toLowerCase().startsWith(m.slice(0, 4))) ?? 'neutral';
        logMood(mood, 3, 'voice');
        return { tool: 'log_mood', ok: true, summary: `Logged: feeling ${mood}` };
      }
      case 'log_habit': {
        const name = a.habit.trim().replace(/^\w/, (c) => c.toUpperCase());
        logHabit(name);
        return { tool: 'log_habit', ok: true, summary: `${name} done for today ✓` };
      }
      case 'remember':
        if (addMemory(a.text, 'fact', 'user')) learned({ kind: 'memory', detail: a.text });
        return { tool: 'remember', ok: true, summary: "I'll remember that" };
      case 'forget': {
        const q = a.text.toLowerCase();
        const hit = getState().memories.find((m) => m.text.toLowerCase().includes(q));
        if (!hit) return { tool: 'forget', ok: false, summary: "I couldn't find that memory" };
        forgetMemory(hit.id);
        return { tool: 'forget', ok: true, summary: `Forgotten: "${hit.text}"` };
      }
    }
  } catch (e) {
    return { tool: call.name, ok: false, summary: `That didn't work: ${(e as Error).message}` };
  }
  return { tool: call.name, ok: false, summary: 'Unknown action' };
}
