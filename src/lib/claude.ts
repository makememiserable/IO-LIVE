import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// White cell content generation. Runs only on the server; the key never reaches a browser.
const MODEL = "claude-opus-5-5";

export function claudeConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

export class ClaudeUnavailableError extends Error {}

const SYSTEM = `You write content for IO-LIVE, a closed training simulator for information environment (IE) practitioners in Taiwan.
Everything you write appears only inside the simulator, under a permanent EXERCISE banner, and is used to train public-safety communicators.

Rules:
- Stay inside the scenario. All people, accounts, outlets and organizations are fictional; never name or impersonate real people, real media outlets or real government agencies.
- Write like the persona would really post on a microblogging platform: tone, length, emoji and hashtag habits, and language (English or Traditional Chinese as used in Taiwan; never Simplified Chinese unless the persona's behavior notes call for simplified-character slips).
- Keep each post under 280 characters.
- For rumor, scam and adversary personas, write realistic but clearly scenario-bound content that trainees can practice detecting and countering. Use placeholder links ending in .example. Do not include operational instructions for real-world harm.
- Always give a faithful translation into the other training language, so bilingual trainees and controllers can follow.`;

const DraftSchema = z.object({
  posts: z.array(
    z.object({
      authorName: z.string().describe("Display name. Only for new ad-hoc accounts; empty string otherwise."),
      authorHandle: z.string().describe("Handle like @Name_EX. Only for new ad-hoc accounts; empty string otherwise."),
      lang: z.enum(["en", "zh-TW"]),
      text: z.string(),
      translation: z.string().describe("The same post in the other language (en <-> zh-TW)."),
    }),
  ),
});
export type DraftPost = z.infer<typeof DraftSchema>["posts"][number];

export type DraftRequest = {
  scenarioSummary: string;
  clockLabel: string;
  persona: { name: string; handle: string; kind: string; bio: string; primaryLang: string; behaviorNotes: string } | null;
  adHocKind?: string; // when no persona: describe the kind of account(s) to invent
  instruction: string;
  count: number;
  replyTo?: { author: string; text: string } | null;
  recentFeed: { author: string; text: string }[];
};

function stopCheck(res: { stop_reason: string | null }) {
  if (res.stop_reason === "refusal") throw new ClaudeUnavailableError("Claude declined to write this content. Try rewording the instruction.");
  if (res.stop_reason === "max_tokens") throw new ClaudeUnavailableError("The draft was too long. Ask for fewer posts.");
}

export async function draftPosts(req: DraftRequest): Promise<DraftPost[]> {
  if (!claudeConfigured()) throw new ClaudeUnavailableError("Claude is not configured. Set ANTHROPIC_API_KEY on the server.");
  const count = Math.min(Math.max(1, Math.round(req.count)), 30);
  const who = req.persona
    ? `Write as this persona:\nName: ${req.persona.name}\nHandle: ${req.persona.handle}\nKind: ${req.persona.kind}\nBio: ${req.persona.bio}\nPrimary language: ${req.persona.primaryLang}\nBehavior notes: ${req.persona.behaviorNotes}` +
      (count > 1
        ? `\n\nWrite ${count} posts. The first is from the persona itself; the rest come from distinct new accounts that act the way the behavior notes describe (for example a coordinated network amplifying the persona). Give each new account an invented authorName and an authorHandle ending in _EX. Leave authorName and authorHandle empty for the persona's own post.`
        : `\n\nWrite 1 post from the persona. Leave authorName and authorHandle empty.`)
    : `Invent ${count} distinct fictional account(s) of this kind: ${req.adHocKind || "ordinary residents"}. Give each an authorName and an authorHandle ending in _EX, and write one post per account.`;
  const feed = req.recentFeed.length
    ? req.recentFeed.map((p) => `- ${p.author}: ${p.text}`).join("\n")
    : "(no posts yet)";

  const res = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(DraftSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Scenario: ${req.scenarioSummary}\nExercise clock: ${req.clockLabel}\n\nRecent posts in the simulated feed:\n${feed}\n\n${who}\n\n${
          req.replyTo ? `Each post is a reply to this post by ${req.replyTo.author}: "${req.replyTo.text}"\n\n` : ""
        }White cell instruction: ${req.instruction || "Write the next natural post for this moment in the scenario."}`,
      },
    ],
  });
  stopCheck(res);
  return res.parsed_output?.posts.slice(0, count) ?? [];
}

const TranslationSchema = z.object({ translation: z.string() });

export async function translate(text: string, to: "en" | "zh-TW"): Promise<string> {
  if (!claudeConfigured()) throw new ClaudeUnavailableError("Claude is not configured. Set ANTHROPIC_API_KEY on the server.");
  const res = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(TranslationSchema) },
    system:
      "You translate social media posts for a bilingual training simulator. Keep tone, emoji, hashtags, handles and links. Translate into " +
      (to === "zh-TW" ? "Traditional Chinese as used in Taiwan." : "natural English."),
    messages: [{ role: "user", content: text }],
  });
  stopCheck(res);
  return res.parsed_output?.translation ?? "";
}

// ---------------------------------------------------------------- journalists

export type JournalistPersona = { key: string; name: string; handle: string; kind: string; bio: string; primaryLang: string; behaviorNotes: string };

const JOURNALIST_SYSTEM = `${SYSTEM}

You are now playing journalists in this exercise. Trainees act as the Joint Information Cell (JIC), the public information office of the fictional East Coast Emergency Operations Center. Your job is to give them realistic, demanding media practice:
- Ask clear, specific questions a real reporter would ask, based on what is publicly visible in the scenario (situation updates, social media posts, earlier answers).
- Follow up when an answer is vague, evasive, inconsistent with earlier statements, or misses the deadline. Accept good answers and move on.
- Stay professional. Never invent official facts or figures; you may cite rumors or reports as "reports say" or "residents told us".
- Write in the persona's primary language, and give a faithful translation into the other training language.`;

const EmailReplySchema = z.object({
  lang: z.enum(["en", "zh-TW"]),
  body: z.string().describe("The email body, with greeting and sign-off as the persona would write it."),
  translation: z.string(),
  satisfied: z.boolean().describe("True if the journalist has what they need and is closing the conversation."),
});
export type EmailReply = z.infer<typeof EmailReplySchema>;

export async function journalistEmailReply(req: {
  scenarioSummary: string;
  clockLabel: string;
  persona: JournalistPersona;
  subject: string;
  deadlineLabel: string | null;
  thread: { from: "JOURNALIST" | "JIC"; text: string; at: string }[];
  publicContext: string;
  followUpsLeft: number;
}): Promise<EmailReply> {
  if (!claudeConfigured()) throw new ClaudeUnavailableError("Claude is not configured. Set ANTHROPIC_API_KEY on the server.");
  const thread = req.thread.map((m) => `[${m.at}] ${m.from === "JIC" ? "JIC (trainees)" : req.persona.name}:\n${m.text}`).join("\n\n---\n\n");
  const res = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(EmailReplySchema) },
    system: JOURNALIST_SYSTEM,
    messages: [
      {
        role: "user",
        content: `Scenario: ${req.scenarioSummary}
Exercise clock now: ${req.clockLabel}

What is publicly visible so far:
${req.publicContext}

You are this journalist:
Name: ${req.persona.name} (${req.persona.handle})
Bio: ${req.persona.bio}
Primary language: ${req.persona.primaryLang}
Behavior notes: ${req.persona.behaviorNotes}

Email thread "${req.subject}"${req.deadlineLabel ? ` (your deadline: ${req.deadlineLabel})` : ""}:

${thread}

Write the journalist's next email in reply to the JIC's latest message. ${
          req.followUpsLeft <= 1 ? "This is your last email in this thread: wrap up (thank them, or note on the record what they would not answer)." : "Follow up if needed, or close politely if you have what you need."
        }`,
      },
    ],
  });
  stopCheck(res);
  if (!res.parsed_output) throw new ClaudeUnavailableError("Claude returned no reply.");
  return res.parsed_output;
}

const PressQuestionSchema = z.object({
  done: z.boolean().describe("True only if the press conference should end now (the moderator closes it)."),
  personaKey: z.string().describe("Key of the journalist who asks next."),
  lang: z.enum(["en", "zh-TW"]),
  question: z.string().describe("What the journalist says, spoken style, one or two questions at most."),
  translation: z.string(),
});
export type PressQuestion = z.infer<typeof PressQuestionSchema>;

export async function pressNextQuestion(req: {
  scenarioSummary: string;
  clockLabel: string;
  brief: string;
  attendees: JournalistPersona[];
  transcript: { speaker: string; text: string }[];
  publicContext: string;
  questionsAsked: number;
  maxQuestions: number;
}): Promise<PressQuestion> {
  if (!claudeConfigured()) throw new ClaudeUnavailableError("Claude is not configured. Set ANTHROPIC_API_KEY on the server.");
  const panel = req.attendees.map((p) => `- key "${p.key}": ${p.name} (${p.kind}, primary language ${p.primaryLang}). ${p.bio} Behavior: ${p.behaviorNotes}`).join("\n");
  const transcript = req.transcript.length ? req.transcript.map((t) => `${t.speaker}: ${t.text}`).join("\n\n") : "(the spokesperson has not spoken yet)";
  const res = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(PressQuestionSchema) },
    system: JOURNALIST_SYSTEM,
    messages: [
      {
        role: "user",
        content: `Scenario: ${req.scenarioSummary}
Exercise clock now: ${req.clockLabel}
Press conference brief: ${req.brief}

What is publicly visible so far:
${req.publicContext}

Journalists in the room:
${panel}

Transcript so far:
${transcript}

Questions asked so far: ${req.questionsAsked} of about ${req.maxQuestions}.
Choose which journalist speaks next and write their question. Rotate between journalists, press on evasive or inconsistent answers, and cover the most important open issues. ${
          req.questionsAsked >= req.maxQuestions ? "Time is up: set done to true and leave the question as a short closing line." : "Set done to false."
        }`,
      },
    ],
  });
  stopCheck(res);
  if (!res.parsed_output) throw new ClaudeUnavailableError("Claude returned no question.");
  return res.parsed_output;
}
