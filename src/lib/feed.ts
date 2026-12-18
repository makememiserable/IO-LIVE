import { db } from "./db";
import { scenarioClock, tick } from "./exercise";
import { growth, viewsFor } from "./reach";
import type { Session } from "./session";

export type FeedAuthor = {
  type: "persona" | "adhoc" | "team";
  name: string;
  nameZh: string;
  handle: string;
  verified: boolean;
  kind: string; // persona kind, "TEAM" or "ADHOC"
};

export type FeedMedia = { id: string; kind: "IMAGE" | "VIDEO"; url: string; altEn: string; altZh: string };

/** White cell only: what the post really is. */
export type FeedDisinfo = { infoType: string; technique: string; truthEn: string; truthZh: string; narrative: string; amplify: string };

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
  repostOf: { id: string; author: FeedAuthor; content: string; removed: boolean; media: FeedMedia[]; label: string; labelReason: string } | null;
  replies: number;
  reposts: number;
  likes: number;
  likedByMe: boolean;
  views: number;
  media: FeedMedia[];
  label: string; // NONE | LABELLED | REMOVED
  labelReason: string;
  /** Removed by the platform: trainees see a notice instead of the post. */
  removed: boolean;
  note: { lang: string; body: string; bodyAlt: string | null } | null; // approved context note
  flags: number; // team assessments of this post
  injectSerial: string | null; // controllers only
  disinfo: FeedDisinfo | null; // controllers only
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
  repostOf: { include: { persona: true, media: { orderBy: { position: "asc" }, include: { asset: { select: { id: true, kind: true, altEn: true, altZh: true } } } } } },
  media: { orderBy: { position: "asc" }, include: { asset: { select: { id: true, kind: true, altEn: true, altZh: true } } } },
  notes: { where: { status: "APPROVED" }, take: 1 },
  // The team's first correction: a reply, or a quote with text
  replies: { where: { authorUserId: { not: null } }, select: { scenarioMin: true }, orderBy: { scenarioMin: "asc" }, take: 1 },
  reposts: { where: { authorUserId: { not: null }, content: { not: "" } }, select: { scenarioMin: true }, orderBy: { scenarioMin: "asc" }, take: 1 },
  _count: { select: { replies: true, reposts: true, likes: true, assessments: true } },
} as const;

const mediaView = (m: { asset: { id: string; kind: string; altEn: string; altZh: string } }): FeedMedia => ({
  id: m.asset.id,
  kind: m.asset.kind as "IMAGE" | "VIDEO",
  url: `/api/media/${m.asset.id}`,
  altEn: m.asset.altEn,
  altZh: m.asset.altZh,
});

type ReachRow = {
  scenarioMin: number;
  amplify: string;
  label: string;
  labelMin: number | null;
  replies: { scenarioMin: number }[];
  reposts: { scenarioMin: number }[];
  notes: { decidedMin: number | null; scenarioMin: number }[];
};

/** Growth of a post since it was made, given what the team and platform have done about it. */
export function reachOf(p: ReachRow, clock: number) {
  const counters = [p.replies[0]?.scenarioMin, p.reposts[0]?.scenarioMin].filter((x): x is number => x !== undefined);
  return growth(
    {
      postedMin: p.scenarioMin,
      amplify: p.amplify,
      counterMin: counters.length ? Math.min(...counters) : null,
      noteMin: p.notes[0] ? (p.notes[0].decidedMin ?? p.notes[0].scenarioMin) : null,
      labelMin: p.labelMin,
      label: p.label,
    },
    clock,
  );
}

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
  const clock = scenarioClock(ex);
  const hide = (row: { label: string }) => !isControl && row.label === "REMOVED";

  const posts: FeedPost[] = rows.map((p) => {
    const g = reachOf(p, clock);
    const removed = hide(p);
    const likes = p._count.likes + p.simLikes + g.likes;
    return {
      id: p.id,
      author: authorOf(p),
      writtenBy: p.authorUser?.displayName ?? null,
      lang: p.lang,
      content: removed ? "" : p.content,
      contentAlt: removed ? null : p.contentAlt,
      scenarioMin: p.scenarioMin,
      parentId: p.parentId,
      replyTo: p.parent ? { handle: authorOf(p.parent).handle, content: hide(p.parent) ? "" : p.parent.content } : null,
      repostOf: p.repostOf
        ? {
            id: p.repostOf.id,
            author: authorOf(p.repostOf),
            content: hide(p.repostOf) ? "" : p.repostOf.content,
            removed: hide(p.repostOf),
            media: hide(p.repostOf) ? [] : p.repostOf.media.map(mediaView),
            label: p.repostOf.label,
            labelReason: p.repostOf.labelReason,
          }
        : null,
      replies: p._count.replies,
      reposts: p._count.reposts + p.simReposts + g.reposts,
      likes,
      likedByMe: liked.has(p.id),
      views: viewsFor(likes, p.persona?.followers ?? p.authorFollowers ?? 200) + g.views,
      media: removed ? [] : p.media.map(mediaView),
      label: p.label,
      labelReason: p.labelReason,
      removed,
      note: p.notes[0] && !removed ? { lang: p.notes[0].lang, body: p.notes[0].body, bodyAlt: p.notes[0].bodyAlt } : null,
      flags: p._count.assessments,
      injectSerial: isControl ? (p.injectEvent?.inject?.serial ?? null) : null,
      disinfo: isControl && p.infoType ? { infoType: p.infoType, technique: p.technique, truthEn: p.truthEn, truthZh: p.truthZh, narrative: p.narrative, amplify: p.amplify } : null,
    };
  });

  return {
    exercise: { id: ex.id, name: ex.name, status: ex.status, clock, speed: ex.speed, team },
    posts,
    sitreps: sitreps.map((s) => ({ id: s.id, scenarioMin: s.scenarioMin, contentEn: s.contentEn, contentZh: s.contentZh })),
    released,
    activity,
    serverTime: new Date().toISOString(),
  };
}
