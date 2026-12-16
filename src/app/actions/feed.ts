"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canView } from "@/lib/feed";
import { scenarioClock } from "@/lib/exercise";
import { ClaudeUnavailableError, translate } from "@/lib/claude";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

const MAX_LEN = 560; // generous for mixed-language posts; the composer shows 280 as the target

const postSchema = z.object({
  exerciseId: z.string().min(1),
  content: z.string().trim().max(MAX_LEN),
  lang: z.enum(["en", "zh-TW"]),
  parentId: z.string().optional(),
  repostOfId: z.string().optional(),
});

/** A trainee (or controller) posts as the training team's account. */
export async function createTeamPost(input: z.input<typeof postSchema>): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  const v = postSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const { exerciseId, content, lang, parentId, repostOfId } = v.data;
  if (!content && !repostOfId) return { ok: false, error: "empty" };
  if (!(await canView(session, exerciseId))) return { ok: false, error: "forbidden" };
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || ex.status === "ENDED" || ex.status === "PLANNED") return { ok: false, error: "notRunning" };
  for (const ref of [parentId, repostOfId]) {
    if (ref && !(await db.post.findFirst({ where: { id: ref, exerciseId } }))) return { ok: false, error: "invalid" };
  }
  await db.post.create({
    data: { exerciseId, authorUserId: session.uid, lang, content, parentId, repostOfId, scenarioMin: scenarioClock(ex) },
  });
  return { ok: true, data: null };
}

export async function toggleLike(postId: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  const post = await db.post.findUnique({ where: { id: postId } });
  if (!post || !(await canView(session, post.exerciseId))) return { ok: false, error: "forbidden" };
  const key = { postId_userId: { postId, userId: session.uid } };
  if (await db.postLike.findUnique({ where: key })) await db.postLike.delete({ where: key });
  else await db.postLike.create({ data: { postId, userId: session.uid } });
  return { ok: true, data: null };
}

/** Returns a translation of a post, asking Claude once and storing the result. */
export async function translatePost(postId: string): Promise<ActionResult<string>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  const post = await db.post.findUnique({ where: { id: postId } });
  if (!post || !(await canView(session, post.exerciseId))) return { ok: false, error: "forbidden" };
  if (post.contentAlt) return { ok: true, data: post.contentAlt };
  try {
    const t = await translate(post.content, post.lang === "zh-TW" ? "en" : "zh-TW");
    await db.post.update({ where: { id: postId }, data: { contentAlt: t } });
    return { ok: true, data: t };
  } catch (e) {
    return { ok: false, error: e instanceof ClaudeUnavailableError ? e.message : "translationFailed" };
  }
}
