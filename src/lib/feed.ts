import { db } from "./db";
import { scenarioClock, tick } from "./exercise";
import type { Session } from "./session";

export type FeedAuthor = {
  type: "persona" | "adhoc" | "team";
  name: string;
  nameZh: string;
  handle: string;
  verified: boolean;
  kind: string; // persona kind, "TEAM" or "ADHOC"
};

export type FeedPost = {
  id: string;
  author: FeedAuthor;
  writtenBy: string | null; // trainee who wrote a team post
  lang: string;
  content: string;
  contentAlt: string | null;
  scenarioMin: number;
  parentId: string | null;
  replyTo: { handle: string; content: string } | null;
  repostOf: { id: string; author: FeedAuthor; content: string } | null;
  replies: number;
  reposts: number;
  likes: number;
  likedByMe: boolean;
  injectSerial: string | null; // controllers only
};

export type Sitrep = { id: string; scenarioMin: number; contentEn: string; contentZh: string };

export type ExerciseState = {
  exercise: {
    id: string;
    name: string;
    status: string;
    clock: number;
    speed: number;
    team: { name: string; nameZh: string; handle: string };
  };
  posts: FeedPost[];
  sitreps: Sitrep[];
  /** White cell only: MSEL inject id -> scenario minute it was released. */
  released: Record<string, number>;
  /** White cell only: team posts per trainee. */
  activity: { name: string; posts: number; emails: number; pressAnswers: number; lastMin: number }[];
  serverTime: string;
};

/** Can this session see the exercise? Trainees only if they take part in it. */
export async function canView(session: Session, exerciseId: string) {
  if (session.role !== "TRAINEE") return true;
  const p = await db.participant.findUnique({ where: { exerciseId_userId: { exerciseId, userId: session.uid } } });
  return Boolean(p);
}

const postInclude = {
  persona: true,
  authorUser: { select: { displayName: true } },
  injectEvent: { select: { inject: { select: { serial: true } } } },
  parent: { include: { persona: true } },
  repostOf: { include: { persona: true } },
  _count: { select: { replies: true, reposts: true, likes: true } },
} as const;

export async function getExerciseState(exerciseId: string, session: Session, limit = 300): Promise<ExerciseState | null> {
  const ex = await tick(exerciseId);
  if (!ex) return null;
  const isControl = session.role !== "TRAINEE";
  const team = { name: ex.teamName, nameZh: ex.teamNameZh, handle: ex.teamHandle };

  type Row = { persona: { nameEn: string; nameZh: string; handle: string; verified: boolean; kind: string } | null; authorName: string | null; authorHandle: string | null; authorUserId: string | null };
  const authorOf = (p: Row): FeedAuthor => {
    if (p.persona) return { type: "persona", name: p.persona.nameEn, nameZh: p.persona.nameZh, handle: p.persona.handle, verified: p.persona.verified, kind: p.persona.kind };
    if (p.authorUserId) return { type: "team", name: team.name, nameZh: team.nameZh, handle: team.handle, verified: true, kind: "TEAM" };
    return { type: "adhoc", name: p.authorName ?? "?", nameZh: p.authorName ?? "?", handle: p.authorHandle ?? "@unknown", verified: false, kind: "ADHOC" };
  };

  const [rows, myLikes, sitreps] = await Promise.all([
    db.post.findMany({ where: { exerciseId }, orderBy: { createdAt: "desc" }, take: limit, include: postInclude }),
    db.postLike.findMany({ where: { userId: session.uid, post: { exerciseId } }, select: { postId: true } }),
    db.injectEvent.findMany({ where: { exerciseId, channel: "SITREP" }, orderBy: { firedAt: "desc" } }),
  ]);
  const released: Record<string, number> = {};
  const activity: ExerciseState["activity"] = [];
  if (isControl) {
    const evs = await db.injectEvent.findMany({ where: { exerciseId, injectId: { not: null } }, select: { injectId: true, scenarioMin: true } });
    for (const e of evs) released[e.injectId!] = e.scenarioMin;
    const parts = await db.participant.findMany({ where: { exerciseId }, include: { user: { select: { id: true, displayName: true } } } });
    for (const pt of parts) {
      const [agg, em, pr] = await Promise.all([
        db.post.aggregate({ where: { exerciseId, authorUserId: pt.userId }, _count: true, _max: { scenarioMin: true } }),
        db.emailMessage.aggregate({ where: { thread: { exerciseId }, authorUserId: pt.userId }, _count: true, _max: { scenarioMin: true } }),
        db.pressTurn.aggregate({ where: { session: { exerciseId }, authorUserId: pt.userId }, _count: true, _max: { scenarioMin: true } }),
      ]);
      const last = Math.max(agg._max.scenarioMin ?? -1, em._max.scenarioMin ?? -1, pr._max.scenarioMin ?? -1);
      activity.push({ name: pt.user.displayName, posts: agg._count, emails: em._count, pressAnswers: pr._count, lastMin: last });
    }
  }
  const liked = new Set(myLikes.map((l) => l.postId));

  const posts: FeedPost[] = rows.map((p) => ({
    id: p.id,
    author: authorOf(p),
    writtenBy: p.authorUser?.displayName ?? null,
    lang: p.lang,
    content: p.content,
    contentAlt: p.contentAlt,
    scenarioMin: p.scenarioMin,
    parentId: p.parentId,
    replyTo: p.parent ? { handle: authorOf(p.parent).handle, content: p.parent.content } : null,
    repostOf: p.repostOf ? { id: p.repostOf.id, author: authorOf(p.repostOf), content: p.repostOf.content } : null,
    replies: p._count.replies,
    reposts: p._count.reposts + p.simReposts,
    likes: p._count.likes + p.simLikes,
    likedByMe: liked.has(p.id),
    injectSerial: isControl ? (p.injectEvent?.inject?.serial ?? null) : null,
  }));

  return {
    exercise: { id: ex.id, name: ex.name, status: ex.status, clock: scenarioClock(ex), speed: ex.speed, team },
    posts,
    sitreps: sitreps.map((s) => ({ id: s.id, scenarioMin: s.scenarioMin, contentEn: s.contentEn, contentZh: s.contentZh })),
    released,
    activity,
    serverTime: new Date().toISOString(),
  };
}
