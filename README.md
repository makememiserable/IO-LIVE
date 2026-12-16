# IO-LIVE

A reusable, bilingual (English / Traditional Chinese, zh-TW) platform for **information environment (IE) training exercises**. Trainees work as a Joint Information Cell during a simulated crisis, mostly natural disasters in Taiwan, while a white cell runs the scenario.

> **Every screen shows an EXERCISE banner. All organizations, people, outlets and accounts are fictional and simulated.**

## Roadmap

| Step | Scope | Status |
| --- | --- | --- |
| 1 | Foundation: app skeleton, roles, bilingual UI, scenario data model, sample typhoon scenario | ✅ Done |
| 2 | Simulated social feed and white cell console (MSEL timeline, live injects, Claude-generated content) | Next |
| 3 | Journalist channels: email inbox with AI journalists, AI video press conference | Planned |
| 4 | Evaluation, after-action review export, hosting | Planned |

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
npm run dev               # http://localhost:3000
```

Demo accounts (password is `SEED_PASSWORD`, default `exercise`): `admin`, `control1`, `control2`, `trainee1`, `trainee2`. Change these before hosting anywhere.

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

## Tech

Next.js 16 (App Router) · TypeScript · Tailwind CSS · Prisma (SQLite for development) · next-intl · zod. Sessions are signed JWT cookies; `src/proxy.ts` gates each area by role.
