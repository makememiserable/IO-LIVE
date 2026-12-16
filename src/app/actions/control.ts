"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { releaseInject, scenarioClock, simulatedEngagement } from "@/lib/exercise";
import { ClaudeUnavailableError, draftPosts, translate, type DraftPost } from "@/lib/claude";
import { formatOffset } from "@/lib/i18n-helpers";
import type { ActionResult } from "./feed";

const SPEEDS = [1, 2, 5, 10, 20, 30, 60] as const;

export async function createExercise(form: FormData) {
  await requireRole("CONTROLLER", "ADMIN");
  const scenarioId = String(form.get("scenarioId") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const speed = Number(form.get("speed") ?? 10);
  const scenario = await db.scenario.findUnique({ where: { id: scenarioId } });
  if (!scenario || !name || !SPEEDS.includes(speed as (typeof SPEEDS)[number])) redirect("/control?error=invalid");
  const trainees = await db.user.findMany({ where: { role: "TRAINEE" }, select: { id: true } });
  const ex = await db.exercise.create({
    data: { scenarioId, name, speed, participants: { create: trainees.map((t) => ({ userId: t.id, cell: "JIC" })) } },
  });
  redirect(`/control/exercises/${ex.id}`);
}

/** Start, pause, resume or end the exercise clock. */
export async function setExerciseStatus(exerciseId: string, action: "start" | "pause" | "resume" | "end"): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex) return { ok: false, error: "notFound" };
  const now = new Date();
  const banked = scenarioClock(ex, now);
  const data =
    action === "start" && ex.status === "PLANNED"
      ? { status: "RUNNING", startedAt: now, runningSince: now }
      : action === "pause" && ex.status === "RUNNING"
        ? { status: "PAUSED", clockMin: banked, runningSince: null }
        : action === "resume" && ex.status === "PAUSED"
          ? { status: "RUNNING", runningSince: now }
          : action === "end" && ex.status !== "ENDED"
            ? { status: "ENDED", clockMin: banked, runningSince: null, endedAt: now }
            : null;
  if (!data) return { ok: false, error: "invalidTransition" };
  await db.exercise.update({ where: { id: exerciseId }, data });
  revalidatePath(`/control/exercises/${exerciseId}`);
  return { ok: true, data: null };
}

export async function setExerciseSpeed(exerciseId: string, speed: number): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  if (!SPEEDS.includes(speed as (typeof SPEEDS)[number])) return { ok: false, error: "invalid" };
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex) return { ok: false, error: "notFound" };
  const now = new Date();
  // Bank the time run so far at the old speed, then continue at the new one.
  await db.exercise.update({
    where: { id: exerciseId },
    data: { speed, clockMin: scenarioClock(ex, now), runningSince: ex.status === "RUNNING" ? now : null },
  });
  return { ok: true, data: null };
}

/** Jump the clock forward (never back) to a scenario time, e.g. to skip a quiet period. */
export async function jumpClock(exerciseId: string, toMin: number): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || ex.status === "ENDED") return { ok: false, error: "notFound" };
  const now = new Date();
  if (!(toMin > scenarioClock(ex, now))) return { ok: false, error: "invalid" };
  await db.exercise.update({ where: { id: exerciseId }, data: { clockMin: toMin, runningSince: ex.status === "RUNNING" ? now : null } });
  return { ok: true, data: null };
}

export async function fireInject(exerciseId: string, injectId: string, override: { contentEn?: string; contentZh?: string }): Promise<ActionResult> {
  const s = await requireRole("CONTROLLER", "ADMIN");
  const [ex, inj] = await Promise.all([db.exercise.findUnique({ where: { id: exerciseId } }), db.inject.findUnique({ where: { id: injectId } })]);
  if (!ex || !inj || inj.scenarioId !== ex.scenarioId) return { ok: false, error: "notFound" };
  if (ex.status === "PLANNED" || ex.status === "ENDED") return { ok: false, error: "notRunning" };
  const r = await releaseInject(ex, inj, s.uid, override);
  return r.released ? { ok: true, data: null } : { ok: false, error: "alreadyReleased" };
}

const personaPostSchema = z.object({
  exerciseId: z.string(),
  personaId: z.string().optional(),
  authorName: z.string().trim().max(60).optional(),
  authorHandle: z.string().trim().regex(/^@\w{1,30}$/).optional(),
  lang: z.enum(["en", "zh-TW"]),
  content: z.string().trim().min(1).max(560),
  contentAlt: z.string().trim().max(560).optional(),
  parentId: z.string().optional(),
});

/** Live inject: the white cell posts as a scenario persona or an ad-hoc account. */
export async function postAsPersona(input: z.input<typeof personaPostSchema>): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = personaPostSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const d = v.data;
  const ex = await db.exercise.findUnique({ where: { id: d.exerciseId } });
  if (!ex || ex.status === "PLANNED" || ex.status === "ENDED") return { ok: false, error: "notRunning" };
  const persona = d.personaId ? await db.persona.findFirst({ where: { id: d.personaId, scenarioId: ex.scenarioId } }) : null;
  if (!persona && !(d.authorName && d.authorHandle)) return { ok: false, error: "noAuthor" };
  if (d.parentId && !(await db.post.findFirst({ where: { id: d.parentId, exerciseId: ex.id } }))) return { ok: false, error: "invalid" };
  const engagement = persona
    ? simulatedEngagement(persona, ex.id + Date.now())
    : simulatedEngagement({ followers: 300, kind: "ADVERSARY" }, d.authorHandle! + Date.now());
  await db.post.create({
    data: {
      exerciseId: ex.id,
      personaId: persona?.id,
      authorName: persona ? null : d.authorName,
      authorHandle: persona ? null : d.authorHandle,
      lang: d.lang,
      content: d.content,
      contentAlt: d.contentAlt || null,
      parentId: d.parentId,
      scenarioMin: scenarioClock(ex),
      ...engagement,
    },
  });
  return { ok: true, data: null };
}

/** Live SITREP that is not on the MSEL. */
export async function releaseSitrep(exerciseId: string, contentEn: string, contentZh: string): Promise<ActionResult> {
  const s = await requireRole("CONTROLLER", "ADMIN");
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || ex.status === "PLANNED" || ex.status === "ENDED") return { ok: false, error: "notRunning" };
  if (!contentEn.trim() && !contentZh.trim()) return { ok: false, error: "empty" };
  await db.injectEvent.create({
    data: { exerciseId, firedBy: s.uid, channel: "SITREP", scenarioMin: scenarioClock(ex), contentEn: contentEn.trim() || contentZh.trim(), contentZh: contentZh.trim() || contentEn.trim(), note: "LIVE" },
  });
  return { ok: true, data: null };
}

const draftSchema = z.object({
  exerciseId: z.string(),
  personaId: z.string().optional(),
  adHocKind: z.string().max(200).optional(),
  instruction: z.string().max(2000),
  count: z.number().int().min(1).max(30),
  replyToPostId: z.string().optional(),
});

/** Asks Claude for draft posts. Nothing is published until a controller posts a draft. */
export async function draftWithClaude(input: z.input<typeof draftSchema>): Promise<ActionResult<DraftPost[]>> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = draftSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const d = v.data;
  const ex = await db.exercise.findUnique({ where: { id: d.exerciseId }, include: { scenario: true } });
  if (!ex) return { ok: false, error: "notFound" };
  const persona = d.personaId ? await db.persona.findFirst({ where: { id: d.personaId, scenarioId: ex.scenarioId } }) : null;
  const recent = await db.post.findMany({ where: { exerciseId: ex.id }, orderBy: { createdAt: "desc" }, take: 15, include: { persona: true } });
  const nameOf = (p: (typeof recent)[number]) => p.persona?.handle ?? p.authorHandle ?? (p.authorUserId ? ex.teamHandle : "?");
  const replyTo = d.replyToPostId ? recent.find((p) => p.id === d.replyToPostId) ?? (await db.post.findFirst({ where: { id: d.replyToPostId, exerciseId: ex.id }, include: { persona: true } })) : null;
  try {
    const posts = await draftPosts({
      scenarioSummary: ex.scenario.summaryEn,
      clockLabel: formatOffset(Math.floor(scenarioClock(ex))),
      persona: persona && { name: `${persona.nameEn} / ${persona.nameZh}`, handle: persona.handle, kind: persona.kind, bio: persona.bioEn, primaryLang: persona.primaryLang, behaviorNotes: persona.behaviorNotes },
      adHocKind: d.adHocKind,
      instruction: d.instruction,
      count: d.count,
      replyTo: replyTo ? { author: nameOf(replyTo), text: replyTo.content } : null,
      recentFeed: recent.reverse().map((p) => ({ author: nameOf(p), text: p.content })),
    });
    return { ok: true, data: posts };
  } catch (e) {
    return { ok: false, error: e instanceof ClaudeUnavailableError ? e.message : "Claude request failed. Try again." };
  }
}

export async function translateText(text: string, to: "en" | "zh-TW"): Promise<ActionResult<string>> {
  await requireRole("CONTROLLER", "ADMIN");
  try {
    return { ok: true, data: await translate(text.slice(0, 2000), to) };
  } catch (e) {
    return { ok: false, error: e instanceof ClaudeUnavailableError ? e.message : "Translation failed." };
  }
}
