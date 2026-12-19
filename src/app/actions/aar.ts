"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import type { ActionResult } from "./feed";

const RATINGS = ["", "MET", "PARTIAL", "NOT_MET"] as const;

const evalSchema = z.object({
  exerciseId: z.string(),
  objectiveKey: z.string().min(1).max(40),
  rating: z.enum(RATINGS),
  observations: z.string().max(4000),
});

/** White cell rating and observations for one training objective. */
export async function saveEvaluation(input: z.input<typeof evalSchema>): Promise<ActionResult> {
  const s = await requireRole("CONTROLLER", "ADMIN");
  const v = evalSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const { exerciseId, objectiveKey, rating, observations } = v.data;
  const ex = await db.exercise.findUnique({ where: { id: exerciseId }, include: { scenario: { include: { objectives: { select: { key: true } } } } } });
  if (!ex || !ex.scenario.objectives.some((o) => o.key === objectiveKey)) return { ok: false, error: "notFound" };
  await db.evaluation.upsert({
    where: { exerciseId_objectiveKey: { exerciseId, objectiveKey } },
    create: { exerciseId, objectiveKey, rating, observations: observations.trim(), updatedBy: s.uid },
    update: { rating, observations: observations.trim(), updatedBy: s.uid },
  });
  return { ok: true, data: null };
}

const notesSchema = z.object({
  exerciseId: z.string(),
  summary: z.string().max(6000),
  sustain: z.string().max(6000),
  improve: z.string().max(6000),
});

/** Overall summary, and what to sustain and improve. */
export async function saveAarNotes(input: z.input<typeof notesSchema>): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = notesSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const r = await db.exercise.updateMany({
    where: { id: v.data.exerciseId },
    data: { aarSummary: v.data.summary.trim(), aarSustain: v.data.sustain.trim(), aarImprove: v.data.improve.trim() },
  });
  return r.count ? { ok: true, data: null } : { ok: false, error: "notFound" };
}

/** Lets trainees see the debrief (the truth behind each false post). Only after ENDEX. */
export async function setDebriefOpen(exerciseId: string, open: boolean): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex) return { ok: false, error: "notFound" };
  if (open && ex.status !== "ENDED") return { ok: false, error: "notEnded" };
  await db.exercise.update({ where: { id: exerciseId }, data: { debriefOpen: open } });
  return { ok: true, data: null };
}
