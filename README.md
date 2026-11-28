# Companion

An AI character companion for personal well-being: a friendly cartoon companion you talk to, who remembers what matters to you, keeps a mood journal, and checks in on you.

## Quick start for evaluators

You need **Docker** and about **5 minutes**. No API keys, accounts or `.env` file are needed.

### Step 1. Install Docker

- **Windows or Mac:** install [Docker Desktop](https://www.docker.com/products/docker-desktop/).
  - On Windows, keep **"Use WSL 2 instead of Hyper-V"** ticked during installation, and restart the PC if it asks.
- **Linux:** install [Docker Engine](https://docs.docker.com/engine/install/) and the [Compose plugin](https://docs.docker.com/compose/install/linux/).

### Step 2. Start Docker

1. **Windows or Mac:** open **Docker Desktop** and wait until it says **"Engine running"** (bottom left, green). This takes up to a minute the first time.
2. Check that Docker is ready. Open a terminal (on Windows: **PowerShell**) and run:

   ```bash
   docker version
   ```

   You should see a **Client** section and a **Server** section. If the Server section shows an error, Docker isn't running yet: see [Troubleshooting](#troubleshooting).

### Step 3. Get the code

```bash
git clone https://github.com/aryaneelshivam/reet.git
cd reet
```

No Git? On the [GitHub page](https://github.com/aryaneelshivam/reet), click **Code → Download ZIP**, unzip it, and open a terminal in the unzipped folder.

### Step 4. Start the app

From inside the `reet` folder, run:

```bash
docker compose up --build
```

- **The first build takes about 3 to 5 minutes**: it downloads Node.js and nginx, installs packages and builds the web app. Later starts take seconds.
- It's ready when the output stops at a line like `Configuration complete; ready for start up`.
- Leave this terminal open: the app runs as long as the command does.

### Step 5. Open it

Go to **http://localhost:8080** in **Chrome** or **Edge**. They're recommended because their speech recognition powers voice input in the browser.

You'll start with a short onboarding: name yourself, create and name your companion, pick a personality and a check-in time, and make a pinky promise.

### Step 6. Things to try

- **Tap the character:** they react. Press and hold to talk, if your browser allows the microphone.
- **Chat:** tap the speech-bubble button (bottom right, next to the microphone), or swipe up, and tell them something personal, like *"My sister Priya has her interview on Monday."* A small toast shows what they remembered (*Met someone new · Priya*), and they'll ask how it went later.
- **Commands:** *"remind me to call Maa at 6pm"* or *"remember that I love mango lassi"*.
- **Dictate a note:** the notepad button (bottom, second from left). Your words become a note with important words highlighted.
- **Menu (top left):** your notes, the mood journal with its charts and calendar heatmap, people, memories (see or delete anything it knows), and settings.
- **Settings → Brain:** shows **Hosted server · connected**, and whether Claude replies and the natural voice are on.

### Step 7. Stop it

Press **Ctrl + C** in the terminal, then run:

```bash
docker compose down
```

### Troubleshooting

| What you see | What to do |
|---|---|
| `error during connect ... //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified` (Windows) | **Docker Desktop isn't running.** Open Docker Desktop, wait for "Engine running", check with `docker version`, then run the command again. |
| `Cannot connect to the Docker daemon` (Mac or Linux) | Same cause: start Docker Desktop, or on Linux run `sudo systemctl start docker`. |
| Docker Desktop won't start on Windows | In Docker Desktop → Settings → General, turn on **"Use the WSL 2 based engine"**. If WSL is missing, run `wsl --install` in an Administrator PowerShell and restart. If it says virtualization is disabled, turn on **Intel VT-x / AMD SVM** in the PC's BIOS. |
| Docker is in Windows containers mode | Right-click the Docker icon in the system tray → **Switch to Linux containers…** |
| `docker: command not found`, or `compose` isn't a docker command | Docker or its Compose plugin isn't installed: see Step 1. |
| `port is already allocated` / port 8080 in use | Use another port: on Mac or Linux `APP_PORT=3000 docker compose up --build`, in Windows PowerShell `$env:APP_PORT=3000; docker compose up --build`, then open http://localhost:3000. |
| The build fails while downloading packages | Check your internet connection (a company proxy or VPN can block downloads) and run the command again. |
| The page loads but the chat says *"Offline replies"* | The app couldn't reach the hosted server (no internet?). Everything still works with the built-in offline brain and the browser's voice. |

## How it works without keys

**No keys needed, and nothing to set up.** The app talks to the hosted companion server (on Fly.io), which holds the API keys, so you get the full experience: Claude replies, memory and follow-ups, and the natural ElevenLabs voice. It needs an internet connection; without one, the app keeps working with its built-in offline brain and the browser's voice.

| Feature | Online (hosted server) | Offline |
|---|---|---|
| Replies | Claude | Built-in offline brain |
| Speaking aloud | Natural ElevenLabs voice | The browser's voice |
| Memory, follow-ups, story so far | Claude-powered | On-device pattern matching |
| Character, animations, onboarding, avatar editor, dictation, notes with highlights, mood journal and charts, reminders, check-ins | ✔ | ✔ |

Settings → Brain shows **Hosted server · connected**, and whether Claude replies and the natural voice are on.

What runs: `app`, the Expo web build served by nginx on port 8080 (`Dockerfile`; set `APP_PORT` to use another port).

**Optional: run the companion server locally too.** To use your own keys, or none (the app then says **"key not set"** in Settings → Brain, Settings → Voice and the chat), copy `.env.example` to `.env` next to `docker-compose.yml`, set `COMPANION_SERVER_URL=http://localhost:8787`, replace any key placeholders you want to use (a key left as a placeholder counts as not set), and run:

```bash
docker compose --profile local-server up --build
```

This also starts `server`, the companion server on port 8787 (`server/Dockerfile`).

Some features need the phone app rather than the browser: Whisper speech recognition, on-device AI models and native notifications. Build it with EAS (see "Running it → 2. Phone app" below).

## About Companion

You get a customisable cartoon companion, a person dressed in Indian attire, who:

- **listens and talks** like a warm friend (text or voice), with a voice that adapts to your mood
- **journals for you in the background**: moods, people, important dates, habits and memories are picked up from ordinary conversation (ambient logging)
- **reaches out first**: unprompted thoughts when you open the app, a daily check-in notification, heads-ups before birthdays, streak celebrations, "how did the dentist go?" follow-ups
- **does things on your phone by voice**: "open messages", "call my daughter", "text Anna saying I'll be late", "remind me to take my tablets at 8pm", "put dentist on my calendar Friday at 3pm", "add milk to my list"
- **lets you control what it knows**: every memory can be seen, pinned, forgotten or exported
- **gives you things to do without chatting**: petting, one-tap mood check-ins, breathing together, a timeline of moments together
- **has a warm onboarding**: create your companion in the avatar editor, name them, pick their personality, download what runs on the phone, and finish with a pinky promise

It is designed for people who are lonely, older, or going through a hard time: large type, slow-voice options, gentle check-ins, crisis detection with real helplines, and nudges to reach out to real people.

## Architecture

```
src/app/            Expo Router screens
  onboarding.tsx    welcome → your name → create your companion (avatar editor) → name them → personality → check-in time → pinky promise
  avatar.tsx        the Create Avatar editor, from Settings
  menu.tsx, tasks.tsx  the home screen's menu and to-do sheets
  (main)/index       home: just the character (tap, hold to talk, swipe up to chat), status, close-up toggle
  (main)/journal     mood timeline, habits/streaks, important dates, notes, moments together
  (main)/people      people map (closer = mentioned more, colour = how you feel about them), call/text
  (main)/memories    user-controlled memory (pin / forget / add / export)
  (main)/settings    companion look, voice, check-ins, brain, privacy
  capture.tsx       quick-capture sheet (deep link: companion://capture?mode=reminder&voice=1)
src/lib/
  brain/index.ts    one conversational turn: command routing → conversation → ambient logging
  brain/cloud.ts    talks to /server (Claude), app never holds an API key
  brain/cactus.*.ts on-device LLM + tool calling via Cactus (Needle model when the registry has one)
  brain/offline.ts  rule-based replies so it always answers
  tools/registry.ts tool schemas + instant deterministic command parser
  tools/actions.ts  executors: Linking (apps/calls/SMS), expo-contacts, expo-calendar, expo-notifications
  voice/stt.*.ts    whisper.cpp (whisper.rn) on phones; Web Speech API on web
  voice/tts.ts      on-device TTS with mood-adaptive pitch and rate
  extract.ts        heuristic ambient extraction (moods, people, dates, habits, memories)
  proactive.ts      unprompted thoughts, milestones, scheduled check-ins
  safety.ts         crisis detection + helplines
server/             Node proxy to Claude (claude-opus-5-5): /chat and /extract (structured output)
```

**Brain fallback order (Settings → Brain → auto):** your companion server (Claude) → on-device Cactus model → offline rule-based replies. Phone commands never go to the cloud: they're parsed instantly by `parseCommand`, with the on-device tool model as a backup for phrasing the rules miss.

## Running it

### 1. Web preview (no setup, limited)

```bash
npm install
```

```bash
npx expo start --web
```

Chat, onboarding, journal, people map, memories and offline replies all work. Voice input uses the browser's recogniser (Chrome or Edge). Calls, SMS, calendar, notifications and on-device models need the phone app.

### 2. Phone app (full features)

whisper.rn, Cactus and the device APIs are native modules, so **Expo Go will not work**. You need a development build. `eas.json` is already configured (profiles: `development`, `development-simulator`, `preview`, `production`).

Build in the cloud (no Xcode needed), one time:

```bash
npx eas-cli@latest login
```

```bash
npx eas-cli@latest init
```

Then build an installable Android APK (fastest way to try it; EAS prints a QR code to install it):

```bash
npx eas-cli@latest build --profile development --platform android
```

For iPhone (needs an Apple Developer account; EAS walks you through registering your device):

```bash
npx eas-cli@latest build --profile development --platform ios
```

Once it's installed, start the dev server and open the app on your phone (same Wi-Fi):

```bash
npx expo start --dev-client
```

Or build locally (needs Xcode / Android Studio):

```bash
npx expo run:ios
```

Then, in the app, open **Settings** and:

- **Download voice model** (whisper `ggml-base.en`, about 142 MB) for on-device speech recognition.
- **Download on-device models** (Cactus) for offline chat and command understanding.
- Optionally connect the **companion server** for the best conversation quality.

### 3. Companion server (Claude)

```bash
cd server && npm install
```

Put your keys in `server/.env`: copy `server/.env.example` to `server/.env` and fill in `ANTHROPIC_API_KEY`. The server loads that file when it starts. Keep keys out of the app itself, including the project's root `.env`, because Expo builds `EXPO_PUBLIC_` variables into the app.

```bash
npm --prefix server start
```

Put `http://<your-computer's-LAN-IP>:8787` in Settings → Brain → Companion server URL. It uses `claude-opus-5-5` at low effort for snappy replies, caches the persona prompt, and has server-side refusal fallbacks enabled (`fallbacks: "default"`).

### 4. Hosting the server for everyone (Fly.io)

Release builds talk to a hosted copy of the same server, so the app works for anyone, anywhere, without a computer nearby. It runs on [Fly.io](https://fly.io) unchanged, from `server/Dockerfile`, as **one always-on machine** in Singapore (the closest region to India) with HTTPS. It has to be one machine: natural-voice clips are kept in memory between `/speak` and `/audio/<id>`. The settings are in `server/fly.toml`.

One-time setup, from the `server` folder:

```bash
fly auth login
fly launch --copy-config --no-deploy --ha=false --name <unique-name> --region sin
fly secrets import < .env            # your ANTHROPIC_API_KEY / ELEVENLABS_API_KEY, straight from server/.env
fly secrets set COMPANION_TOKEN=<the token in src/lib/config.ts>
fly deploy --ha=false
```

The server is then at `https://<unique-name>.fly.dev`. Updates are just `fly deploy`. Logs: `fly logs`.

**How the app finds it.** The hosted address and its access token are built into every build (release, dev and web) in `src/lib/config.ts`, so nobody has to enter anything. A build can point elsewhere with `EXPO_PUBLIC_SERVER_URL` (the Docker setup points at its own local server), and Settings → Brain → Companion server → Change takes another address. Installs with no address switch to the hosted one, and so, once, does an old local-network address from testing. The token is sent only to the hosted server.

**What protects your keys.** The token keeps out casual traffic, but anything built into an app can be dug out of it, so the real protection is the server's rate limits: per phone (an anonymous random id the app makes on first use) 40 requests a minute and 1,500 a day, and per network IP 300 a minute and 15,000 a day (looser, because many phones on a mobile network share an IP). Change them with the `RATE_DEVICE_MINUTE`, `RATE_DEVICE_DAY`, `RATE_IP_MINUTE` and `RATE_IP_DAY` secrets (0 turns one off). A phone that hits a limit falls back to the offline brain and the phone's own voice until it resets. Also set a monthly spend limit in the Anthropic and ElevenLabs consoles.

## Talking to it (voice)

The mic button (home screen and chat) works two ways:

- **Hold to talk.** Press and hold, talk, and let go to send. While you hold, a pill says "Listening · let go to send". Holding the character itself does the same. A quick tap shows a reminder of the gestures and records nothing.
- **Slide up to lock: hands-free.** While holding, slide up onto the lock. From then on it's a conversation: it listens, notices when you pause (about 1.2 s), answers out loud, then listens again. A bar shows what's happening (Listening… / Got it… / Thinking… / "… is talking") with a live level meter. Tap the bar, or the character, to end your turn early or to cut a reply short. **End** stops it. Leaving the screen or the app also ends it.

How it works:
- `src/lib/voice/useConversation.ts`: the controller for the two modes and the turn-taking loop. It never listens while the companion is speaking, so it doesn't hear itself.
- Spotting when you've finished:
  - **Phones** (`stt.native.ts`): from the microphone level, compared against a running estimate of the room's background noise. Silent recordings restart every 20 s; one turn is capped at 45 s.
  - **Web** (`stt.ts`): from when the last word was recognised.
- `src/components/TalkButton.tsx`: the hold-and-slide button, the hands-free bar and the hold status pill.
- Hands-free replies are always spoken, even if "Speak replies aloud" is off in Settings.
- Screen readers: activating the mic, or a magic tap on the character, starts or ends a hands-free conversation.

## Archived: the planet world

The 3D planet home (react-three-fiber) is parked in `archive/world/`, outside the app and not bundled. To bring it back, move it to `src/components/world/`, reinstall its packages (below), and render `<World>` behind the character on the home screen.

```bash
npx expo install three @react-three/fiber expo-gl
```

## The People (default character style)

The companion is an original flat 2D person: chunky shapes, big heads and big eyes, no outlines. You build them in the **Create Avatar** editor, which opens in onboarding and from Settings → "Customize look":

- **Body:** start from a ready-made friend (Remy, Juno, Amara, Kenji, Rosa, Theo), plus skin tone and freckles.
- **Hair:** colour and 9 styles. **Face:** eye colour, eye shape, nose.
- **Glasses and earrings**, **facial hair** (in the hair colour), and **headwear**: beanie, cap, headband or headscarf.
- **Clothes:** top style and colour, shirt, trousers, shoes, headphones.
- A 🎲 button gives a random look. The preview zooms in to the face for face tabs and out to the full body for body and clothes.

On the home screen, the button next to + switches between the full body and a head-and-neck close-up.

- `src/components/buddy/avatar.ts`: the avatar type, all options and palettes, the presets, and validation for saved data.
- `src/components/buddy/parts.tsx`: the drawing for every option, in a 240×240 box. The figure has a natural build, about three heads tall (straight torso, slim arms, long legs). The head is drawn large and scaled onto the body (`HEAD_SCALE`), so faces keep their detail.
- `src/components/buddy/Buddy.tsx`: the motion (breathing, head sway, blinks, glances, lip-sync, a wave on tap) and the close-up camera. No hops, spins or floating.
- `src/components/avatar/AvatarBuilder.tsx`: the editor. `src/app/avatar.tsx` is its Settings screen.
- `src/components/character/Character.tsx`: what every screen renders: the companion's avatar, drawn by `Buddy`.

### Features you can pick (an Indian wardrobe)

Everything in the editor is Indian attire and adornment:

- **Outfits:** kurta, kurti, salwar kameez (with dupatta), anarkali, saree (blouse, pleats and pallu), lehenga choli, sherwani, kurta with a Nehru jacket, and dhoti kurta (with angavastram). Each brings the right churidar, salwar or dhoti underneath.
  - Colour, plus an accent colour for the dupatta, blouse or jacket.
  - Fabric: plain, zari border, bandhani or block print.
  - Footwear: juttis or Kolhapuris.
- **Head coverings:** dupatta over the head, hijab, dastar, patka, pagri (with its tail), Gandhi topi and skullcap.
- **Hair:** choti, two plaits, bun, ponytail, pigtails, long, wavy, bob, curls, short, side parting, puff and bald. Colours include henna, grey and white. Add a gajra, a maang tikka, or both.
- **Jewellery:** studs, jhumkas, chandbalis or hoops; nose pin or nath; chain, choker or mala; glass bangles, gold bangles or a kada; mehendi on the hands; glasses.
- **Face:** six face shapes; bindi, decorative bindi, tilak or a beauty spot; moustache, curled moustache, goatee, beard or long beard. Skin and eye colours span an Indian range.
- **Presets:** seven starting points — Priya, Arjun, Meenakshi, Harpreet, Ayesha, Raghav and Ishita.
- **Older saves:** they map onto the nearest Indian piece (a hoodie becomes a kurta, a headscarf a hijab).
- **Geometry:** each face shape's layout is in `faces.ts`, and each outfit's legwear, sleeves and drape are in `OUTFIT_INFO` (`avatar.ts`).

### Motion and moods (`Buddy.tsx`, `Emotes.tsx`)

- **Alive when idle:** it breathes, its head sways and its hair follows a beat later, and it blinks with real eyelids. The eyes make tiny movements and glance around. Every 7–14 s it does something: looks around, glances at you and smiles, hums (with music notes), shifts its weight or stretches. When sleepy it yawns and z's float up; when sad it sighs.
- **Follows you:** its eyes and face turn towards your mouse pointer on web or your finger on a phone.
- **Moods:** each of the eight moods has its own eyes, lids, brows, mouth and posture. Thinking shows three animated dots. Listening makes it lean in, widens its pupils, and adds nods as you speak. Talking adds lip-sync, eyebrow flashes, small nods and hand gestures.
- **Touch:** tapping the head is a pat (hearts), the face a boop (a wink and its tongue out), the body a poke (it squashes, then laughs) and the legs a tickle. Stroking the head pets it. Tapping six times quickly makes it dizzy (spiral eyes). Holding it starts talking. Its feet always stay on the ground.
- **Reactions** the app can trigger with `react={{ kind, key }}`: wave, pat, boop, poke, tickle, cheer (star eyes and sparkles), nod, shake, surprise, love (heart eyes), sparkle, comfort, dizzy, preen and yawn. Home uses them: a wave when you open the app, a nod when you send a message, and a response to each mood check-in (cheering for joyful, yawning for tired, comforting for sad or lonely). The editor plays one for every change.
- **Hair and accessories have physics.** Loose parts hang on real damped springs (stiffness, damping, mass) that chase what they're attached to, so they trail behind, overshoot and settle. This covers back hair, the ponytail, plaits and choti (two linked segments, so they bend like a rope), jhumkas, chandbalis and hoops (pendulums), the maang tikka, the pagri's tail, the hijab's drape, and the free end of the dupatta, pallu or angavastram. Curly hair also jiggles when the character squashes or pops. Every existing motion drives them (tilts, nods, pokes, leaning, dizzy wobbles, turning to look at you), and a soft "breeze" keeps long hair moving when idle. Each loose part is its own small drawing (`rigOf` in `parts.tsx` gives its box and pivot), and the springs run on the native thread (`Animated.spring` following another animated value). The still pictures in the editor draw everything in one piece.
- **Respects "Reduce motion":** with the system setting on, faces still change but the big movements and floating emotes are skipped.

### Feedback across the app (`ui.tsx`)

- Buttons, chips, tiles and icons shrink slightly under your finger and spring back, with a haptic tick on phones.
- Switches tick when flipped. Checkboxes pop when ticked.
- A small toast confirms saves: "Remembered", "Date saved", "Added Sam", "Reminder set for…", "Looking good!".
- In chat, messages slide in and a typing indicator shows while it thinks. The mic pulses while it listens, and a dot pulses when a thought is waiting. The status card springs open.


## Notes on the libraries you suggested

| Asked for | What's used | Why |
|---|---|---|
| whisper.cpp | `whisper.rn` (official RN binding of whisper.cpp) | 16 kHz mono PCM captured with `expo-audio`'s stream API, saved to WAV, and transcribed on-device. |
| gTTS | `expo-speech` (system TTS) | gTTS is a Python library that calls Google's servers. System TTS works offline, keeps audio on the phone, and lets the voice adapt pitch/rate per mood. A cloud voice can be added server-side later. |
| Needle by Cactus Compute | `cactus-react-native` with tool calling | At runtime the app looks in the Cactus model registry for a Needle model and uses it for commands; if none is listed it falls back to Cactus's default model. Cactus's docs show Needle via Python (`cactus-needle`), so check that the RN registry includes it. |

## Safety

- Crisis language (self-harm, suicide) triggers a card with helplines (988, Samaritans, Tele-MANAS, findahelpline.com, emergency number) alongside a calm reply. Command parsing is skipped for those messages.
- The companion never claims to be human, avoids medical/legal/financial advice, and nudges users towards real people.
- SMS opens the system composer: the user always taps Send themselves.
- All data stays on the device (AsyncStorage). "Start over" erases everything.

## Not done yet

- iOS/Android home-screen widget and Siri/Assistant shortcuts for capture without opening the app (the `companion://capture` deep link is ready for them).
- Wake-word / always-listening mode.
- Encrypting local storage (e.g. SQLCipher or expo-secure-store for a key).
- Not yet run on a physical device: native voice, Cactus and device actions are typechecked against the installed SDKs, but untested on hardware.

## Natural voice

The on-phone voice is only as good as the voices installed on the phone. For a natural, human-sounding voice, give the companion server an [ElevenLabs](https://elevenlabs.io) key. The app then speaks every reply in a neural voice that streams as it is generated, and the character's mouth follows the real loudness of the speech.

Add `ELEVENLABS_API_KEY=...` to `server/.env` (see the companion server setup above), then restart the server with `npm --prefix server start`. Settings → Voice then lists your account's voices.

Optional settings:

- `ELEVENLABS_VOICE_ID`: the default voice. Without it, the server picks an Indian-accented voice from your account. People can also pick a voice in Settings → Voice.
- `ELEVENLABS_MODEL`: defaults to `eleven_v4_turbo` (expressive and fast). Use `eleven_flash_v2_5` for the lowest latency or `eleven_v4` for the highest quality.
- `ELEVENLABS_API_BASE`: for example `https://api.in.residency.elevenlabs.io` for India data residency.

How it behaves:

- The voice works without `ANTHROPIC_API_KEY` too, so you can run the server for the voice alone.
- The companion's mood shapes the delivery: livelier when happy, calmer and slower when concerned or sad.
- It is used only in Auto and Cloud modes. Offline and On-device modes keep everything on the phone and use the best on-phone voice, at its natural pitch.
- If the server can't be reached, the app falls back to the on-phone voice.

Privacy and cost: with the natural voice on, each reply's text goes from your server to ElevenLabs to be spoken. ElevenLabs bills per character, so check your plan.

## Personal conversations

With the companion server (cloud brain), each reply is built from:

- **A stable persona** (`buildPersona` in `src/lib/persona.ts`), cached on the server. It keeps the companion the same person every time: natural spoken style, replies in the user's language (Hinglish included), practical help when asked, and no invented memories.
- **This turn's context** (`buildContext`): the date and time, how long since you last talked, the story so far, things to ask about, and the memories and people related to what was just said.
- **The story so far**: once older messages pile up, the server folds them into a running summary (`POST /summarize`), so past conversations aren't forgotten after the last 16 messages. It's stored on the phone as `story`.
- **Follow-ups**: the journaling step notices things worth asking about later (an interview, a doctor's visit), and the companion brings each one up once it has happened. It marks them done when you say how it went.

Everything is still stored only on the phone; the server keeps nothing between requests except short-lived voice clips.
