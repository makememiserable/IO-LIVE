# IO-LIVE

A reusable, bilingual (English / Traditional Chinese, zh-TW) platform for **information environment (IE) training exercises**. Trainees work as a Joint Information Cell during a simulated crisis, mostly natural disasters in Taiwan, while a white cell runs the scenario.

> **Every screen shows an EXERCISE banner. All organizations, people, outlets and accounts are fictional and simulated.**

## Roadmap

| Step | Scope | Status |
| --- | --- | --- |
| 1 | Foundation: app skeleton, roles, bilingual UI, scenario data model, sample typhoon scenario | ✅ Done |
| 2 | Simulated social feed and white cell console (MSEL timeline, live injects, Claude-generated content) | ✅ Done |
| 3 | Journalist channels: email inbox with AI journalists, AI video press conference | ✅ Done |
| 4 | Evaluation, after-action review export, hosting | Next |

## Roles

| Role | Home | What they do |
| --- | --- | --- |
| Trainee | `/trainee` | Joint Information Cell member: monitors, posts, answers media |
| White cell controller | `/control` | Runs the exercise, releases injects, plays personas |
| Administrator | `/admin` | Manages users and scenario packages |

## Quick start

Requires Node.js 20+.

```bash
npm install
cp .env.example .env      # then set AUTH_SECRET (openssl rand -base64 32)
npm run setup             # create the database, seed demo users, import scenarios
npm run dev               # http://localhost:3000 (also creates or updates the database first)
```

To let the white cell draft posts and translate with Claude, also set `ANTHROPIC_API_KEY` in `.env`. Without it everything else works and controllers write posts by hand.

Demo accounts (password is `SEED_PASSWORD`, default `exercise`): `admin`, `control1`, `control2`, `trainee1`, `trainee2`. Change these before hosting anywhere.

## Running an exercise

1. A controller opens **White Cell**, creates an exercise from a scenario and picks a speed (scenario minutes per real minute). Every trainee account is added to it.
2. **Start (STARTEX)** starts the exercise clock. MSEL injects release automatically when the clock reaches them; a controller can also release one early, edit it first, pause, change speed or jump ahead.
3. Trainees open **Social feed** and work as the team account (`@JointInfoCell_EX`): post, reply, quote, repost, like, and show translations. Each team post records which trainee wrote it.
4. The console shows the live feed, the MSEL with release status, trainee activity, SITREPs, and a **live inject** panel to post as any persona or a new ad-hoc account, reply as a persona, release a live SITREP, or ask Claude to draft posts (one, or a swarm of up to 30 accounts such as a coordinated network). Drafts are only published when a controller posts them.

5. **Media inbox.** EMAIL injects arrive in the trainees' inbox with the journalist's deadline. When the team replies, Claude answers as the journalist (up to 3 follow-ups per thread). The white cell chooses whether these replies go out automatically, wait for review, or are switched off, and can write as any journalist at any time.
6. **Press conference.** A PRESS inject opens the press room. The spokesperson gives an opening statement, then AI journalists ask questions aloud (browser text-to-speech) on animated video tiles; the spokesperson answers by voice (browser speech recognition) or typing. Claude picks who asks next and follows up on weak answers; without Claude the scenario's scripted questions are used. Controllers can queue their own questions, which are asked next. The full transcript is kept.

The clock and timed injects need no background worker: each poll from an open trainee or console page advances them.

## Scenario packages

A scenario is a single JSON file at `scenarios/<slug>/scenario.json`. New exercises need no code changes: copy the sample, edit, then validate and import.

```bash
npm run scenario:validate   # check every package against the schema
npm run scenario:import     # load packages into the database
```

A package contains:

- **objectives**: training objectives with measures of performance (`OBJ-n`)
- **personas**: fictional accounts (officials, media, journalists, citizens, influencers, NGOs, rumor sources, adversaries) with bios and behavior notes that guide the white cell and Claude
- **injects**: the Master Scenario Events List (MSEL). Each has a time offset from STARTEX, a channel (`FEED`, `EMAIL`, `PRESS`, `SITREP`), bilingual content, the expected trainee action, linked objectives and private controller notes (ground truth)

All trainee-facing text is required in both `en` and `zh-TW`. The schema lives in `src/lib/scenario-schema.ts`; it also checks persona and objective references, duplicate serials and timing.

A scenario that has been used by an exercise is never overwritten on re-import. Give a new edition a new slug.

### Included scenario

`typhoon-kestrel-east-coast`: Typhoon Kestrel (fictional) makes landfall near Hualien. 72 scenario hours, 21 injects, 14 personas, covering public safety messaging, a reservoir rumor, influencer amplification, a donation scam, a coordinated inauthentic network exploiting a real grievance, recycled "proof" video, unconfirmed casualty figures, and journalist emails plus a press conference.

### Scenario format additions (step 3)

- `replyDeadlineMin` on EMAIL injects: minutes after release by which the journalist wants an answer.
- `press` on PRESS injects: `attendees` (persona keys) and scripted `questions` (`persona`, `en`, `zh-TW`) used when Claude is unavailable.

## Press room voices

Journalists' questions are read aloud. With `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` in `.env`, the server uses Azure neural voices: native Taiwan Mandarin (HsiaoChen, HsiaoYu, YunJhe) and several English accents. Azure's free tier gives 500,000 characters a month, far more than a press conference uses. Without the key, or if Azure fails, the browser's own voices are used.

Give a persona `"voice": "female"` or `"male"` in `scenario.json` to pick its kind of voice. Each persona always keeps the same voice.

## Video avatars

The press room ships with a free, built-in animated avatar (`src/components/media/JournalistAvatar.tsx`) and the browser's own voices. A commercial real-time avatar service (for example a face-only, bring-your-own-LLM API) can replace it behind the same component, with Claude still writing the questions.

## Tech

Next.js 16 (App Router) · TypeScript · Tailwind CSS · Prisma (SQLite for development) · next-intl · zod. Sessions are signed JWT cookies; `src/proxy.ts` gates each area by role.
