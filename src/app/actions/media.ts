"use server";

import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession, requireRole } from "@/lib/auth";
import { canView } from "@/lib/feed";
import { scenarioClock } from "@/lib/exercise";
import { claudeConfigured, ClaudeUnavailableError } from "@/lib/claude";
import { addModeratorTurn, advancePress, endPress, generateJournalistEmail } from "@/lib/journalists";
import type { ActionResult } from "./feed";

const lang = z.enum(["en", "zh-TW"]);

async function threadForSession(threadId: string) {
  const session = await getSession();
  if (!session) return null;
  const thread = await db.emailThread.findUnique({ where: { id: threadId }, include: { exercise: true } });
  if (!thread || !(await canView(session, thread.exerciseId))) return null;
  return { session, thread };
}

// ------------------------------------------------------------------ trainees

export async function markThreadRead(threadId: string): Promise<ActionResult> {
  const ctx = await threadForSession(threadId);
  if (!ctx) return { ok: false, error: "forbidden" };
  if (ctx.session.role === "TRAINEE") await db.emailMessage.updateMany({ where: { threadId, direction: "IN", status: "SENT" }, data: { readByTeam: true } });
  return { ok: true, data: null };
}

export async function replyEmail(threadId: string, body: string, l: "en" | "zh-TW"): Promise<ActionResult> {
  const ctx = await threadForSession(threadId);
  if (!ctx) return { ok: false, error: "forbidden" };
  const { thread, session } = ctx;
  if (!body.trim() || body.length > 8000 || !lang.safeParse(l).success) return { ok: false, error: "invalid" };
  if (thread.exercise.status !== "RUNNING" && thread.exercise.status !== "PAUSED") return { ok: false, error: "notRunning" };
  await db.emailMessage.create({
    data: { threadId, direction: "OUT", source: "TEAM", authorUserId: session.uid, lang: l, body: body.trim(), scenarioMin: scenarioClock(thread.exercise) },
  });
  if (thread.exercise.journalistMode !== "MANUAL" && claudeConfigured()) {
    // The journalist answers after the response is sent, so the trainee isn't kept waiting.
    after(async () => {
      try {
        await generateJournalistEmail(threadId);
      } catch (e) {
        console.error("journalist email failed", e);
      }
    });
  }
  return { ok: true, data: null };
}

async function pressForSession(sessionId: string) {
  const session = await getSession();
  if (!session) return null;
  const press = await db.pressSession.findUnique({ where: { id: sessionId }, include: { exercise: true } });
  if (!press || !(await canView(session, press.exerciseId))) return null;
  return { session, press };
}

/** The spokesperson walks up to the podium: opening statement, then the first question. */
export async function startPress(sessionId: string, statement: string, l: "en" | "zh-TW"): Promise<ActionResult<{ warning?: string }>> {
  const ctx = await pressForSession(sessionId);
  if (!ctx) return { ok: false, error: "forbidden" };
  const { press, session } = ctx;
  if (press.status !== "OPEN") return { ok: false, error: "alreadyStarted" };
  if (press.exercise.status !== "RUNNING" && press.exercise.status !== "PAUSED") return { ok: false, error: "notRunning" };
  const claimed = await db.pressSession.updateMany({ where: { id: sessionId, status: "OPEN" }, data: { status: "LIVE", startedAt: new Date() } });
  if (claimed.count === 0) return { ok: false, error: "alreadyStarted" };
  const clock = scenarioClock(press.exercise);
  await addModeratorTurn(sessionId, "open", clock);
  if (statement.trim()) {
    await db.pressTurn.create({ data: { sessionId, role: "SPOKESPERSON", source: "TEAM", authorUserId: session.uid, lang: l, text: statement.trim().slice(0, 8000), scenarioMin: clock } });
  }
  const r = await advancePress(sessionId);
  return { ok: true, data: { warning: r.warning } };
}

/** The spokesperson answers the current question; the next journalist then asks. */
export async function answerPress(sessionId: string, text: string, l: "en" | "zh-TW"): Promise<ActionResult<{ ended: boolean; warning?: string }>> {
  const ctx = await pressForSession(sessionId);
  if (!ctx) return { ok: false, error: "forbidden" };
  const { press, session } = ctx;
  if (press.status !== "LIVE") return { ok: false, error: "notLive" };
  if (!text.trim() || !lang.safeParse(l).success) return { ok: false, error: "invalid" };
  await db.pressTurn.create({
    data: { sessionId, role: "SPOKESPERSON", source: "TEAM", authorUserId: session.uid, lang: l, text: text.trim().slice(0, 8000), scenarioMin: scenarioClock(press.exercise) },
  });
  const r = await advancePress(sessionId);
  return { ok: true, data: { ended: r.ended, warning: r.warning } };
}

export async function finishPress(sessionId: string): Promise<ActionResult> {
  const ctx = await pressForSession(sessionId);
  if (!ctx) return { ok: false, error: "forbidden" };
  await endPress(sessionId);
  return { ok: true, data: null };
}

// ---------------------------------------------------------------- white cell

export async function setJournalistMode(exerciseId: string, mode: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  if (!["AUTO", "REVIEW", "MANUAL"].includes(mode)) return { ok: false, error: "invalid" };
  await db.exercise.update({ where: { id: exerciseId }, data: { journalistMode: mode } });
  return { ok: true, data: null };
}

export async function approveEmailDraft(messageId: string, body: string, bodyAlt: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const m = await db.emailMessage.findUnique({ where: { id: messageId }, include: { thread: { include: { exercise: true } } } });
  if (!m || m.status !== "DRAFT") return { ok: false, error: "notFound" };
  await db.emailMessage.update({
    where: { id: messageId },
    data: { status: "SENT", body: body.trim() || m.body, bodyAlt: bodyAlt.trim() || m.bodyAlt, scenarioMin: scenarioClock(m.thread.exercise), createdAt: new Date() },
  });
  return { ok: true, data: null };
}

export async function discardEmailDraft(messageId: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  await db.emailMessage.deleteMany({ where: { id: messageId, status: "DRAFT" } });
  return { ok: true, data: null };
}

/** Ask Claude for the journalist's next email now, as a draft to review. */
export async function requestJournalistDraft(threadId: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  try {
    const m = await generateJournalistEmail(threadId, { asDraft: true });
    return m ? { ok: true, data: null } : { ok: false, error: "nothingToAnswer" };
  } catch (e) {
    return { ok: false, error: e instanceof ClaudeUnavailableError ? e.message : "Claude request failed." };
  }
}

const controllerEmailSchema = z.object({
  exerciseId: z.string(),
  threadId: z.string().optional(),
  personaId: z.string().optional(),
  subjectEn: z.string().max(200).optional(),
  subjectZh: z.string().max(200).optional(),
  deadlineAfterMin: z.number().int().positive().max(24 * 60).optional(),
  lang,
  body: z.string().trim().min(1).max(8000),
  bodyAlt: z.string().max(8000).optional(),
});

/** Live inject: a journalist emails the team (new thread or follow-up), written by the white cell. */
export async function controllerEmail(input: z.input<typeof controllerEmailSchema>): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = controllerEmailSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const d = v.data;
  const ex = await db.exercise.findUnique({ where: { id: d.exerciseId } });
  if (!ex || (ex.status !== "RUNNING" && ex.status !== "PAUSED")) return { ok: false, error: "notRunning" };
  const clock = scenarioClock(ex);
  const msg = { direction: "IN", source: "CONTROLLER", lang: d.lang, body: d.body, bodyAlt: d.bodyAlt?.trim() || null, scenarioMin: clock };
  if (d.threadId) {
    const t = await db.emailThread.findFirst({ where: { id: d.threadId, exerciseId: ex.id } });
    if (!t) return { ok: false, error: "notFound" };
    await db.emailMessage.create({ data: { ...msg, threadId: t.id } });
  } else {
    const persona = d.personaId ? await db.persona.findFirst({ where: { id: d.personaId, scenarioId: ex.scenarioId } }) : null;
    if (!persona || !(d.subjectEn || d.subjectZh)) return { ok: false, error: "invalid" };
    await db.emailThread.create({
      data: {
        exerciseId: ex.id,
        personaId: persona.id,
        subjectEn: d.subjectEn || d.subjectZh!,
        subjectZh: d.subjectZh || d.subjectEn!,
        deadlineMin: d.deadlineAfterMin ? clock + d.deadlineAfterMin : null,
        messages: { create: msg },
      },
    });
  }
  return { ok: true, data: null };
}

/** Open an unscripted press conference. */
export async function openPress(exerciseId: string, attendeeKeys: string[], titleEn: string, titleZh: string, briefEn: string, briefZh: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || (ex.status !== "RUNNING" && ex.status !== "PAUSED")) return { ok: false, error: "notRunning" };
  const keys = (await db.persona.findMany({ where: { scenarioId: ex.scenarioId, key: { in: attendeeKeys } }, select: { key: true } })).map((p) => p.key);
  if (!keys.length) return { ok: false, error: "noAttendees" };
  await db.pressSession.create({
    data: { exerciseId, attendees: keys.join(","), titleEn: titleEn.trim() || "Press conference", titleZh: titleZh.trim() || "記者會", briefEn, briefZh },
  });
  return { ok: true, data: null };
}

/** Queue a white cell question; it is asked next, ahead of Claude and the script. */
export async function queuePressQuestion(sessionId: string, personaId: string, text: string, l: "en" | "zh-TW", textAlt?: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const s = await db.pressSession.findUnique({ where: { id: sessionId }, include: { exercise: true } });
  if (!s || s.status === "CLOSED") return { ok: false, error: "notFound" };
  const persona = await db.persona.findFirst({ where: { id: personaId, scenarioId: s.exercise.scenarioId } });
  if (!persona || !text.trim()) return { ok: false, error: "invalid" };
  await db.pressTurn.create({ data: { sessionId, role: "JOURNALIST", status: "QUEUED", source: "CONTROLLER", personaId, lang: l, text: text.trim(), textAlt: textAlt?.trim() || null, scenarioMin: scenarioClock(s.exercise) } });
  return { ok: true, data: null };
}

export async function controllerEndPress(sessionId: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  await endPress(sessionId);
  return { ok: true, data: null };
}
