import "server-only";
import { db } from "./db";
import { scenarioClock } from "./exercise";
import { formatOffset } from "./i18n-helpers";
import { publicContext } from "./public-context";
import { ClaudeUnavailableError, journalistEmailReply, pressNextQuestion, type JournalistPersona } from "./claude";

export const MAX_AI_EMAILS_PER_THREAD = 3;

const toJournalist = (p: { key: string; nameEn: string; nameZh: string; handle: string; kind: string; bioEn: string; primaryLang: string; behaviorNotes: string }): JournalistPersona => ({
  key: p.key,
  name: `${p.nameEn} / ${p.nameZh}`,
  handle: p.handle,
  kind: p.kind,
  bio: p.bioEn,
  primaryLang: p.primaryLang,
  behaviorNotes: p.behaviorNotes,
});

/**
 * Has Claude write the journalist's next email in a thread. Stored as SENT (AUTO mode)
 * or DRAFT (REVIEW mode, or when a controller asks for a draft). Returns null when
 * there is nothing to do.
 */
export async function generateJournalistEmail(threadId: string, opts: { asDraft?: boolean } = {}) {
  const thread = await db.emailThread.findUnique({
    where: { id: threadId },
    include: { persona: true, exercise: { include: { scenario: true } }, messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!thread) return null;
  const ex = thread.exercise;
  if (ex.status === "ENDED" || ex.status === "PLANNED") return null;
  const sent = thread.messages.filter((m) => m.status === "SENT");
  const aiSoFar = thread.messages.filter((m) => m.source === "AI").length;
  if (aiSoFar >= MAX_AI_EMAILS_PER_THREAD) return null;
  if (thread.messages.some((m) => m.status === "DRAFT")) return null; // one pending draft at a time
  if (sent.at(-1)?.direction !== "OUT") return null; // only answer the team

  const reply = await journalistEmailReply({
    scenarioSummary: ex.scenario.summaryEn,
    clockLabel: formatOffset(Math.floor(scenarioClock(ex))),
    persona: toJournalist(thread.persona),
    subject: thread.subjectEn,
    deadlineLabel: thread.deadlineMin != null ? formatOffset(Math.floor(thread.deadlineMin)) : null,
    thread: sent.map((m) => ({ from: m.direction === "IN" ? "JOURNALIST" : "JIC", text: m.body, at: formatOffset(Math.floor(m.scenarioMin)) })),
    publicContext: await publicContext(ex.id, ex.teamHandle),
    followUpsLeft: MAX_AI_EMAILS_PER_THREAD - aiSoFar,
  });
  const draft = opts.asDraft || ex.journalistMode === "REVIEW";
  return db.emailMessage.create({
    data: {
      threadId,
      direction: "IN",
      source: "AI",
      status: draft ? "DRAFT" : "SENT",
      lang: reply.lang,
      body: reply.body,
      bodyAlt: reply.translation,
      scenarioMin: scenarioClock(ex),
    },
  });
}

type ScriptedQ = { persona: string; en: string; "zh-TW": string };

const MODERATOR = {
  open: { en: "Good afternoon. The spokesperson will give a short statement and then take questions.", zh: "各位午安。發言人將先發表簡短聲明，接著開放提問。" },
  close: { en: "Thank you, everyone. That concludes today's press conference.", zh: "謝謝各位，今天的記者會到此結束。" },
};

export async function addModeratorTurn(sessionId: string, which: "open" | "close", clock: number) {
  const m = MODERATOR[which];
  await db.pressTurn.create({ data: { sessionId, role: "MODERATOR", source: "SCRIPTED", lang: "en", text: m.en, textAlt: m.zh, scenarioMin: clock } });
}

/**
 * Puts the next journalist question into the transcript: a question the white cell
 * queued, else one from Claude, else the next scripted question. Closes the
 * session when the panel is done. Returns false when the session ended.
 */
export async function advancePress(sessionId: string): Promise<{ ended: boolean; source: string | null; warning?: string }> {
  const s = await db.pressSession.findUnique({
    where: { id: sessionId },
    include: { exercise: { include: { scenario: true } }, turns: { orderBy: { createdAt: "asc" }, include: { persona: true } } },
  });
  if (!s || s.status !== "LIVE") return { ended: true, source: null };
  const ex = s.exercise;
  const clock = scenarioClock(ex);

  const queued = s.turns.find((t) => t.status === "QUEUED");
  if (queued) {
    // Move it to the end of the transcript.
    await db.pressTurn.delete({ where: { id: queued.id } });
    await db.pressTurn.create({ data: { sessionId, role: "JOURNALIST", source: "CONTROLLER", personaId: queued.personaId, lang: queued.lang, text: queued.text, textAlt: queued.textAlt, scenarioMin: clock } });
    return { ended: false, source: "CONTROLLER" };
  }

  const asked = s.turns.filter((t) => t.role === "JOURNALIST" && t.status === "DONE").length;
  const personas = await db.persona.findMany({ where: { scenarioId: ex.scenarioId, key: { in: s.attendees.split(",").filter(Boolean) } } });
  const byKey = new Map(personas.map((p) => [p.key, p]));
  let warning: string | undefined;

  if (asked < s.maxQuestions + 2) {
    try {
      const q = await pressNextQuestion({
        scenarioSummary: ex.scenario.summaryEn,
        clockLabel: formatOffset(Math.floor(clock)),
        brief: s.briefEn,
        attendees: personas.map(toJournalist),
        transcript: s.turns
          .filter((t) => t.status === "DONE")
          .map((t) => ({ speaker: t.role === "SPOKESPERSON" ? "Spokesperson (JIC)" : t.role === "MODERATOR" ? "Moderator" : `${t.persona?.nameEn ?? "Reporter"} [${t.persona?.key}]`, text: t.text })),
        publicContext: await publicContext(ex.id, ex.teamHandle),
        questionsAsked: asked,
        maxQuestions: s.maxQuestions,
      });
      const persona = byKey.get(q.personaKey) ?? personas[0];
      if (!q.done && persona) {
        await db.pressTurn.create({ data: { sessionId, role: "JOURNALIST", source: "AI", personaId: persona.id, lang: q.lang, text: q.question, textAlt: q.translation, scenarioMin: clock } });
        return { ended: false, source: "AI" };
      }
      if (q.done) return endPress(sessionId);
    } catch (e) {
      // Fall through to the scripted questions.
      warning = e instanceof ClaudeUnavailableError ? e.message : "Claude request failed; using scripted questions.";
    }
  }

  const script = JSON.parse(s.scriptJson || "[]") as ScriptedQ[];
  if (s.scriptIdx < script.length && asked < Math.max(s.maxQuestions, script.length)) {
    const q = script[s.scriptIdx];
    const persona = byKey.get(q.persona) ?? personas[0];
    const zhFirst = persona?.primaryLang === "zh-TW";
    await db.$transaction([
      db.pressTurn.create({ data: { sessionId, role: "JOURNALIST", source: "SCRIPTED", personaId: persona?.id, lang: zhFirst ? "zh-TW" : "en", text: zhFirst ? q["zh-TW"] : q.en, textAlt: zhFirst ? q.en : q["zh-TW"], scenarioMin: clock } }),
      db.pressSession.update({ where: { id: sessionId }, data: { scriptIdx: { increment: 1 } } }),
    ]);
    return { ended: false, source: "SCRIPTED", warning };
  }
  return { ...(await endPress(sessionId)), warning };
}

export async function endPress(sessionId: string) {
  const s = await db.pressSession.findUnique({ where: { id: sessionId }, include: { exercise: true } });
  if (!s || s.status === "CLOSED") return { ended: true, source: null };
  const clock = scenarioClock(s.exercise);
  if (s.status === "LIVE") await addModeratorTurn(sessionId, "close", clock);
  await db.pressSession.update({ where: { id: sessionId }, data: { status: "CLOSED", endedAt: new Date() } });
  await db.pressTurn.deleteMany({ where: { sessionId, status: "QUEUED" } });
  return { ended: true, source: null };
}
