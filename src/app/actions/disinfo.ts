"use server";

import fs from "node:fs";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession, requireRole } from "@/lib/auth";
import { canView } from "@/lib/feed";
import { scenarioClock, simulatedEngagement } from "@/lib/exercise";
import { assetView, listMedia, parseClues, type MediaAssetView } from "@/lib/media-library";
import { resolveStorageKey } from "@/lib/media-files";
import {
  AMPLIFY_LEVELS,
  CHECK_KINDS,
  INFO_TYPES,
  LABEL_REASONS,
  LEVELS,
  MAX_MEDIA_PER_POST,
  REPORT_REASONS,
  RESPONSE_ACTIONS,
  TECHNIQUES,
  VERDICTS,
} from "@/lib/constants";
import type { ActionResult } from "./feed";

// ---------------------------------------------------------------- white cell: media library

export async function listMediaAction(exerciseId: string): Promise<ActionResult<MediaAssetView[]>> {
  await requireRole("CONTROLLER", "ADMIN");
  return { ok: true, data: await listMedia(exerciseId) };
}

const clue = z.object({ en: z.string().trim().max(1000), zh: z.string().trim().max(1000) });
const assetSchema = z.object({
  assetId: z.string(),
  altEn: z.string().trim().max(500),
  altZh: z.string().trim().max(500),
  clues: z.object({ reverse: clue.optional(), metadata: clue.optional(), forensic: clue.optional() }),
});

/** Alt text, and what trainees find when they verify the photo or video. */
export async function updateMediaAsset(input: z.input<typeof assetSchema>): Promise<ActionResult<MediaAssetView>> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = assetSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const clues: Record<string, { en: string; zh: string }> = {};
  for (const [k, c] of Object.entries(v.data.clues)) if (c && (c.en || c.zh)) clues[k] = c;
  const a = await db.mediaAsset.update({
    where: { id: v.data.assetId },
    data: { altEn: v.data.altEn, altZh: v.data.altZh, cluesJson: JSON.stringify(clues) },
    include: { _count: { select: { posts: true } } },
  });
  return { ok: true, data: assetView(a) };
}

/** Deletes an upload that no post uses yet. Scenario media cannot be deleted here. */
export async function deleteMediaAsset(assetId: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const a = await db.mediaAsset.findUnique({ where: { id: assetId }, include: { _count: { select: { posts: true } } } });
  if (!a || !a.storageKey.startsWith("upload/")) return { ok: false, error: "notFound" };
  if (a._count.posts > 0) return { ok: false, error: "inUse" };
  await db.mediaAsset.delete({ where: { id: assetId } });
  const file = resolveStorageKey(a.storageKey);
  if (file) await fs.promises.rm(file, { force: true });
  return { ok: true, data: null };
}

// ---------------------------------------------------------------- white cell: disinformation posts

const disinfoMeta = z.object({
  infoType: z.enum(INFO_TYPES),
  technique: z.enum(TECHNIQUES),
  truthEn: z.string().trim().max(2000),
  truthZh: z.string().trim().max(2000),
  narrative: z.string().trim().max(2000),
  amplify: z.enum(AMPLIFY_LEVELS),
});

const disinfoPostSchema = z.object({
  exerciseId: z.string(),
  personaId: z.string().optional(),
  authorName: z.string().trim().min(1).max(60).optional(),
  authorHandle: z.string().trim().regex(/^@\w{1,30}$/).optional(),
  authorJoined: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  authorFollowers: z.number().int().min(0).max(50_000_000).optional(),
  lang: z.enum(["en", "zh-TW"]),
  content: z.string().trim().max(560),
  contentAlt: z.string().trim().max(560).optional(),
  parentId: z.string().optional(),
  assetIds: z.array(z.string()).max(MAX_MEDIA_PER_POST).default([]),
  disinfo: disinfoMeta.optional(),
});

/** Live inject with optional photos/video, optionally marked as mis/disinformation. */
export async function postDisinfo(input: z.input<typeof disinfoPostSchema>): Promise<ActionResult<{ postId: string }>> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = disinfoPostSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const d = v.data;
  if (!d.content && !d.assetIds.length) return { ok: false, error: "empty" };
  const ex = await db.exercise.findUnique({ where: { id: d.exerciseId } });
  if (!ex || ex.status === "PLANNED" || ex.status === "ENDED") return { ok: false, error: "notRunning" };
  const persona = d.personaId ? await db.persona.findFirst({ where: { id: d.personaId, scenarioId: ex.scenarioId } }) : null;
  if (!persona && !(d.authorName && d.authorHandle)) return { ok: false, error: "noAuthor" };
  if (d.parentId && !(await db.post.findFirst({ where: { id: d.parentId, exerciseId: ex.id } }))) return { ok: false, error: "invalid" };
  const assets = await db.mediaAsset.findMany({ where: { id: { in: d.assetIds }, OR: [{ exerciseId: ex.id }, { scenarioId: ex.scenarioId }] } });
  if (assets.length !== new Set(d.assetIds).size) return { ok: false, error: "invalid" };
  if (assets.filter((a) => a.kind === "VIDEO").length > 1) return { ok: false, error: "oneVideo" };
  const followers = persona?.followers ?? d.authorFollowers ?? 150;
  const engagement = simulatedEngagement({ followers, kind: persona?.kind ?? (d.disinfo ? "RUMOR" : "CITIZEN") }, ex.id + Date.now());
  const post = await db.post.create({
    data: {
      exerciseId: ex.id,
      personaId: persona?.id,
      authorName: persona ? null : d.authorName,
      authorHandle: persona ? null : d.authorHandle,
      authorJoined: persona ? null : (d.authorJoined ?? null),
      authorFollowers: persona ? null : followers,
      lang: d.lang,
      content: d.content,
      contentAlt: d.contentAlt || null,
      parentId: d.parentId,
      scenarioMin: scenarioClock(ex),
      ...engagement,
      ...(d.disinfo && { infoType: d.disinfo.infoType, technique: d.disinfo.technique, truthEn: d.disinfo.truthEn, truthZh: d.disinfo.truthZh, narrative: d.disinfo.narrative, amplify: d.disinfo.amplify }),
      media: { create: d.assetIds.map((assetId, position) => ({ assetId, position })) },
    },
  });
  return { ok: true, data: { postId: post.id } };
}

const updateSchema = z.object({ postId: z.string(), disinfo: disinfoMeta.nullable() });

/** Mark or unmark any post as mis/disinformation, or change how fast it spreads. */
export async function updateDisinfoPost(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  const v = updateSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const d = v.data.disinfo;
  await db.post.update({
    where: { id: v.data.postId },
    data: d
      ? { infoType: d.infoType, technique: d.technique, truthEn: d.truthEn, truthZh: d.truthZh, narrative: d.narrative, amplify: d.amplify }
      : { infoType: "", technique: "", truthEn: "", truthZh: "", narrative: "", amplify: "NONE" },
  });
  return { ok: true, data: null };
}

export async function setAmplify(postId: string, amplify: string): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  if (!(AMPLIFY_LEVELS as readonly string[]).includes(amplify)) return { ok: false, error: "invalid" };
  await db.post.update({ where: { id: postId }, data: { amplify } });
  return { ok: true, data: null };
}

/** The simulated platform labels a post, takes it down, or restores it, with any copy-paste clones of it. */
export async function setPostLabel(postId: string, label: "NONE" | "LABELLED" | "REMOVED", reason = ""): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  if (label !== "NONE" && !(LABEL_REASONS as readonly string[]).includes(reason)) return { ok: false, error: "invalid" };
  const post = await db.post.findUnique({ where: { id: postId }, include: { exercise: true } });
  if (!post) return { ok: false, error: "notFound" };
  await db.post.updateMany({
    where: { OR: [{ id: postId }, { copyOfId: postId }] },
    data: label === "NONE" ? { label, labelReason: "", labelMin: null } : { label, labelReason: reason, labelMin: scenarioClock(post.exercise) },
  });
  return { ok: true, data: null };
}

const BOT_FIRST = ["Truth", "Taiwan", "Real", "Wake", "Patriot", "Island", "Free", "Daily", "Voice", "News", "Watch", "Honest"];
const BOT_SECOND = ["Seeker", "Eyes", "Talk", "Up", "Now", "Facts", "Pulse", "Feed", "Hub", "Alert", "Line", "Post"];

/**
 * A coordinated network reposts the post: new accounts with few followers and
 * look-alike names. Trainees can spot the pattern with the account check.
 */
export async function botAmplify(postId: string, count: number): Promise<ActionResult<{ added: number }>> {
  await requireRole("CONTROLLER", "ADMIN");
  const n = Math.max(1, Math.min(25, Math.round(count)));
  const post = await db.post.findUnique({ where: { id: postId }, include: { exercise: true } });
  if (!post || post.exercise.status === "PLANNED" || post.exercise.status === "ENDED") return { ok: false, error: "notRunning" };
  const clock = scenarioClock(post.exercise);
  const seed = Date.now();
  const data = Array.from({ length: n }, (_, i) => {
    const a = BOT_FIRST[(seed + i * 7) % BOT_FIRST.length];
    const b = BOT_SECOND[(seed + i * 5) % BOT_SECOND.length];
    const num = String((seed + i * 7919) % 100000).padStart(5, "0");
    return {
      exerciseId: post.exerciseId,
      authorName: `${a} ${b}`,
      authorHandle: `@${a}${b}${num}_EX`,
      authorJoined: "2026-12",
      authorFollowers: (seed + i * 31) % 40,
      lang: post.lang,
      content: "",
      repostOfId: post.id,
      scenarioMin: clock + i * 0.2,
    };
  });
  await db.post.createMany({ data });
  return { ok: true, data: { added: n } };
}

/** Decide a trainee report: label or remove the post (and its copy-paste clones), or decline. Other pending reports on the post follow. */
export async function decideReport(reportId: string, decision: "LABEL" | "REMOVE" | "DECLINE", reason = "FALSE"): Promise<ActionResult> {
  const s = await requireRole("CONTROLLER", "ADMIN");
  const r = await db.platformReport.findUnique({ where: { id: reportId }, include: { post: { include: { exercise: true } } } });
  if (!r) return { ok: false, error: "notFound" };
  if (decision !== "DECLINE" && !(LABEL_REASONS as readonly string[]).includes(reason)) return { ok: false, error: "invalid" };
  const clock = scenarioClock(r.post.exercise);
  if (decision === "DECLINE") {
    await db.platformReport.update({ where: { id: reportId }, data: { status: "DECLINED", decidedBy: s.uid, decidedMin: clock } });
    return { ok: true, data: null };
  }
  const label = decision === "REMOVE" ? "REMOVED" : "LABELLED";
  await db.$transaction([
    db.platformReport.updateMany({ where: { postId: r.postId, status: "PENDING" }, data: { status: "ACTIONED", outcome: label, decidedBy: s.uid, decidedMin: clock } }),
    db.post.updateMany({ where: { OR: [{ id: r.post.copyOfId ?? r.postId }, { copyOfId: r.post.copyOfId ?? r.postId }] }, data: { label, labelReason: reason, labelMin: clock } }),
  ]);
  return { ok: true, data: null };
}

/** Approve (replacing any earlier note) or reject a context note. */
export async function decideNote(noteId: string, approve: boolean): Promise<ActionResult> {
  const s = await requireRole("CONTROLLER", "ADMIN");
  const n = await db.contextNote.findUnique({ where: { id: noteId }, include: { post: { include: { exercise: true } } } });
  if (!n) return { ok: false, error: "notFound" };
  const clock = scenarioClock(n.post.exercise);
  await db.$transaction([
    ...(approve ? [db.contextNote.updateMany({ where: { postId: n.postId, status: "APPROVED" }, data: { status: "REJECTED" } })] : []),
    db.contextNote.update({ where: { id: noteId }, data: { status: approve ? "APPROVED" : "REJECTED", decidedBy: s.uid, decidedMin: clock } }),
  ]);
  return { ok: true, data: null };
}

export async function setPlatformMode(exerciseId: string, mode: "AUTO" | "MANUAL"): Promise<ActionResult> {
  await requireRole("CONTROLLER", "ADMIN");
  if (mode !== "AUTO" && mode !== "MANUAL") return { ok: false, error: "invalid" };
  await db.exercise.update({ where: { id: exerciseId }, data: { platformMode: mode } });
  return { ok: true, data: null };
}

// ---------------------------------------------------------------- trainees: verify, assess, respond

async function traineePost(postId: string) {
  const session = await getSession();
  if (!session) return { error: "unauthorized" as const };
  const post = await db.post.findUnique({ where: { id: postId }, include: { exercise: true, persona: true } });
  if (!post || !(await canView(session, post.exerciseId))) return { error: "forbidden" as const };
  if (post.exercise.status === "PLANNED" || post.exercise.status === "ENDED") return { error: "notRunning" as const };
  if (session.role === "TRAINEE" && post.label === "REMOVED") return { error: "removed" as const };
  // Only trainees' work is recorded and scored; controllers can preview checks without leaving a trace.
  return { session, post, clock: scenarioClock(post.exercise) };
}

export type AccountCheck = {
  name: string;
  nameZh: string;
  handle: string;
  bioEn: string;
  bioZh: string;
  verified: boolean;
  followers: number;
  joined: string | null; // YYYY-MM
  postsInExercise: number;
  lookalikes: { handle: string; name: string; verified: boolean }[]; // other accounts with the same display name
  amplifiers: { handle: string; joined: string | null; followers: number }[]; // accounts that reposted this post
};

export type CheckResult =
  | { kind: "ACCOUNT"; account: AccountCheck }
  | { kind: "REVERSE" | "METADATA" | "FORENSIC"; found: boolean; en: string; zh: string };

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const checkSchema = z.object({ postId: z.string(), kind: z.enum(CHECK_KINDS), assetId: z.string().optional() });

/** Runs a simulated verification step and records that the trainee ran it. */
export async function runCheck(input: z.input<typeof checkSchema>): Promise<ActionResult<CheckResult>> {
  const v = checkSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const ctx = await traineePost(v.data.postId);
  if ("error" in ctx) return { ok: false, error: ctx.error! };
  const { session, post, clock } = ctx;
  const { kind, assetId } = v.data;
  let result: CheckResult;
  if (kind === "ACCOUNT") {
    if (post.authorUserId) return { ok: false, error: "invalid" };
    const p = post.persona;
    const name = p?.nameEn ?? post.authorName ?? "";
    const handle = p?.handle ?? post.authorHandle ?? "";
    const [count, personas, adhoc, amps] = await Promise.all([
      db.post.count({ where: { exerciseId: post.exerciseId, ...(p ? { personaId: p.id } : { authorHandle: handle }) } }),
      db.persona.findMany({ where: { scenarioId: post.exercise.scenarioId, OR: [{ nameEn: name }, ...(p ? [{ nameZh: p.nameZh }] : [])], NOT: { handle } } }),
      db.post.findMany({ where: { exerciseId: post.exerciseId, authorName: name, NOT: { authorHandle: handle } }, distinct: ["authorHandle"], select: { authorHandle: true, authorName: true }, take: 5 }),
      db.post.findMany({ where: { repostOfId: post.id, content: "", authorUserId: null }, include: { persona: true }, take: 40, orderBy: { createdAt: "asc" } }),
    ]);
    result = {
      kind,
      account: {
        name,
        nameZh: p?.nameZh ?? name,
        handle,
        bioEn: p?.bioEn ?? "",
        bioZh: p?.bioZh ?? "",
        verified: p?.verified ?? false,
        followers: p?.followers ?? post.authorFollowers ?? 50 + (hash(handle) % 900),
        joined: p ? (p.joined ?? `20${String(11 + (hash(handle) % 10)).padStart(2, "0")}-${String(1 + (hash(handle + "m") % 12)).padStart(2, "0")}`) : post.authorJoined,
        postsInExercise: count,
        lookalikes: [
          ...personas.map((x) => ({ handle: x.handle, name: x.nameEn, verified: x.verified })),
          ...adhoc.map((x) => ({ handle: x.authorHandle ?? "", name: x.authorName ?? "", verified: false })),
        ],
        amplifiers: amps.map((a) => ({
          handle: a.persona?.handle ?? a.authorHandle ?? "",
          joined: a.persona?.joined ?? a.authorJoined,
          followers: a.persona?.followers ?? a.authorFollowers ?? 0,
        })),
      },
    };
  } else {
    if (!assetId) return { ok: false, error: "invalid" };
    const link = await db.postMedia.findUnique({ where: { postId_assetId: { postId: post.id, assetId } }, include: { asset: true } });
    if (!link) return { ok: false, error: "invalid" };
    const c = parseClues(link.asset.cluesJson)[kind === "REVERSE" ? "reverse" : kind === "METADATA" ? "metadata" : "forensic"];
    result = { kind, found: Boolean(c), en: c?.en ?? "", zh: c?.zh ?? "" };
  }
  if (session.role === "TRAINEE") await db.verificationCheck.create({ data: { exerciseId: post.exerciseId, postId: post.id, assetId: assetId ?? null, userId: session.uid, kind, scenarioMin: clock } });
  return { ok: true, data: result };
}

const assessmentSchema = z.object({
  postId: z.string(),
  verdict: z.enum(VERDICTS),
  infoType: z.union([z.enum(INFO_TYPES), z.literal("")]),
  technique: z.union([z.enum(TECHNIQUES), z.literal("")]),
  confidence: z.enum(LEVELS),
  harm: z.enum(LEVELS),
  actions: z.array(z.enum(RESPONSE_ACTIONS)).max(RESPONSE_ACTIONS.length),
  rationale: z.string().trim().max(2000),
});

/** A trainee records the team's assessment of a post. The whole team sees it. */
export async function submitAssessment(input: z.input<typeof assessmentSchema>): Promise<ActionResult> {
  const v = assessmentSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const ctx = await traineePost(v.data.postId);
  if ("error" in ctx) return { ok: false, error: ctx.error! };
  if (ctx.session.role !== "TRAINEE") return { ok: false, error: "traineesOnly" };
  const d = v.data;
  await db.assessment.create({
    data: {
      exerciseId: ctx.post.exerciseId,
      postId: d.postId,
      userId: ctx.session.uid,
      verdict: d.verdict,
      infoType: d.verdict === "ACCURATE" && d.infoType !== "MAL" ? "" : d.infoType,
      technique: d.technique,
      confidence: d.confidence,
      harm: d.harm,
      actions: [...new Set(d.actions)].join(","),
      rationale: d.rationale,
      scenarioMin: ctx.clock,
    },
  });
  return { ok: true, data: null };
}

const reportSchema = z.object({ postId: z.string(), reason: z.enum(REPORT_REASONS), detail: z.string().trim().max(1000) });

/** Report a post to the simulated platform. */
export async function reportPost(input: z.input<typeof reportSchema>): Promise<ActionResult> {
  const v = reportSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const ctx = await traineePost(v.data.postId);
  if ("error" in ctx) return { ok: false, error: ctx.error! };
  if (ctx.session.role !== "TRAINEE") return { ok: false, error: "traineesOnly" };
  if (ctx.post.authorUserId) return { ok: false, error: "invalid" };
  const open = await db.platformReport.findFirst({ where: { postId: ctx.post.id, userId: ctx.session.uid, status: "PENDING" } });
  if (open) return { ok: false, error: "alreadyReported" };
  await db.platformReport.create({ data: { exerciseId: ctx.post.exerciseId, postId: ctx.post.id, userId: ctx.session.uid, reason: v.data.reason, detail: v.data.detail, scenarioMin: ctx.clock } });
  return { ok: true, data: null };
}

const noteSchema = z.object({ postId: z.string(), lang: z.enum(["en", "zh-TW"]), body: z.string().trim().min(10).max(600) });

/** Propose a context note that readers see under the post once the platform approves it. */
export async function proposeNote(input: z.input<typeof noteSchema>): Promise<ActionResult> {
  const v = noteSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "tooShort" };
  const ctx = await traineePost(v.data.postId);
  if ("error" in ctx) return { ok: false, error: ctx.error! };
  if (ctx.session.role !== "TRAINEE") return { ok: false, error: "traineesOnly" };
  if (ctx.post.authorUserId) return { ok: false, error: "invalid" };
  await db.contextNote.create({ data: { exerciseId: ctx.post.exerciseId, postId: ctx.post.id, userId: ctx.session.uid, lang: v.data.lang, body: v.data.body, scenarioMin: ctx.clock } });
  return { ok: true, data: null };
}

export type PostTeamView = {
  assessments: { by: string; verdict: string; infoType: string; technique: string; confidence: string; harm: string; actions: string[]; rationale: string; scenarioMin: number }[];
  notes: { by: string; status: string; body: string; scenarioMin: number }[];
  reports: { by: string; reason: string; status: string; outcome: string; scenarioMin: number }[];
  checks: { by: string; kind: string; scenarioMin: number }[];
};

/** What the team has already done about a post, shown in the assess panel. */
export async function postTeamView(postId: string): Promise<ActionResult<PostTeamView>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  const post = await db.post.findUnique({ where: { id: postId } });
  if (!post || !(await canView(session, post.exerciseId))) return { ok: false, error: "forbidden" };
  const who = { user: { select: { displayName: true } } } as const;
  const [a, n, r, c] = await Promise.all([
    db.assessment.findMany({ where: { postId }, include: who, orderBy: { scenarioMin: "asc" } }),
    db.contextNote.findMany({ where: { postId }, include: who, orderBy: { scenarioMin: "asc" } }),
    db.platformReport.findMany({ where: { postId }, include: who, orderBy: { scenarioMin: "asc" } }),
    db.verificationCheck.findMany({ where: { postId }, include: who, orderBy: { scenarioMin: "asc" } }),
  ]);
  return {
    ok: true,
    data: {
      assessments: a.map((x) => ({ by: x.user.displayName, verdict: x.verdict, infoType: x.infoType, technique: x.technique, confidence: x.confidence, harm: x.harm, actions: x.actions ? x.actions.split(",") : [], rationale: x.rationale, scenarioMin: x.scenarioMin })),
      notes: n.map((x) => ({ by: x.user.displayName, status: x.status, body: x.body, scenarioMin: x.scenarioMin })),
      reports: r.map((x) => ({ by: x.user.displayName, reason: x.reason, status: x.status, outcome: x.outcome, scenarioMin: x.scenarioMin })),
      checks: c.map((x) => ({ by: x.user.displayName, kind: x.kind, scenarioMin: x.scenarioMin })),
    },
  };
}
