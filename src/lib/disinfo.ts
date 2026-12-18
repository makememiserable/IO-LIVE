import { db } from "./db";
import { scenarioClock, tick } from "./exercise";
import { reachOf } from "./feed";
import type { Session } from "./session";

export type DisAssessment = {
  id: string;
  by: string;
  verdict: string;
  infoType: string;
  technique: string;
  confidence: string;
  harm: string;
  actions: string[];
  rationale: string;
  scenarioMin: number;
  correct: boolean | null; // white cell only: does the verdict match the truth?
};

export type DisNote = { id: string; by: string; lang: string; body: string; status: string; scenarioMin: number; decidedMin: number | null; decidedBy: string | null };
export type DisReport = { id: string; by: string; reason: string; detail: string; status: string; outcome: string; scenarioMin: number; decidedMin: number | null; decidedBy: string | null };
export type DisCounter = { id: string; by: string; kind: "REPLY" | "QUOTE"; content: string; scenarioMin: number };

export type DisItem = {
  postId: string;
  authorName: string;
  authorNameZh: string;
  handle: string;
  content: string;
  scenarioMin: number;
  mediaCount: number;
  label: string;
  labelReason: string;
  labelMin: number | null;
  reach: { views: number; likes: number; reposts: number; perHour: number; damping: number };
  firstFlagMin: number | null; // first team assessment calling it false or misleading
  checks: Record<string, number>;
  assessments: DisAssessment[];
  counters: DisCounter[];
  notes: DisNote[];
  reports: DisReport[];
  // white cell only
  injectSerial: string | null;
  infoType: string;
  technique: string;
  truthEn: string;
  truthZh: string;
  narrative: string;
  amplify: string;
};

export type DisinfoState = {
  clock: number;
  platformMode: string;
  items: DisItem[];
  pending: { reports: number; notes: number };
};

const FALSEISH = new Set(["FALSE", "MISLEADING"]);

/** Does a trainee verdict match what the white cell says the post really is? */
export function verdictCorrect(verdict: string, infoType: string) {
  if (verdict === "UNVERIFIED") return null;
  return infoType ? FALSEISH.has(verdict) || (infoType === "MAL" && verdict === "ACCURATE") : verdict === "ACCURATE";
}

/**
 * The white cell sees every false post plus anything the team acted on, with the truth and scoring.
 * Trainees see only posts their team assessed, reported or wrote a note for, without the truth.
 */
export async function getDisinfoState(exerciseId: string, session: Session): Promise<DisinfoState | null> {
  const ex = await tick(exerciseId);
  if (!ex) return null;
  const isControl = session.role !== "TRAINEE";
  const clock = scenarioClock(ex);
  const touched = { OR: [{ assessments: { some: {} } }, { reports: { some: {} } }, { notes: { some: {} } }] };
  const rows = await db.post.findMany({
    where: { exerciseId, ...(isControl ? { OR: [{ infoType: { not: "" }, copyOfId: null }, ...touched.OR] } : touched) },
    orderBy: { scenarioMin: "desc" },
    take: 200,
    include: {
      persona: true,
      injectEvent: { select: { inject: { select: { serial: true } } } },
      _count: { select: { media: true } },
      notes: { orderBy: { scenarioMin: "asc" }, include: { user: { select: { displayName: true } } } },
      reports: { orderBy: { scenarioMin: "asc" }, include: { user: { select: { displayName: true } } } },
      assessments: { orderBy: { scenarioMin: "asc" }, include: { user: { select: { displayName: true } } } },
      checks: { select: { kind: true } },
      replies: { where: { authorUserId: { not: null } }, orderBy: { scenarioMin: "asc" }, include: { authorUser: { select: { displayName: true } } } },
      reposts: { where: { authorUserId: { not: null }, content: { not: "" } }, orderBy: { scenarioMin: "asc" }, include: { authorUser: { select: { displayName: true } } } },
    },
  });

  const items: DisItem[] = rows.map((p) => {
    const approved = p.notes.filter((n) => n.status === "APPROVED");
    const g = reachOf({ ...p, notes: approved }, clock);
    const removedForTrainee = !isControl && p.label === "REMOVED";
    const checks: Record<string, number> = {};
    for (const c of p.checks) checks[c.kind] = (checks[c.kind] ?? 0) + 1;
    const flags = p.assessments.filter((a) => FALSEISH.has(a.verdict));
    return {
      postId: p.id,
      authorName: p.persona?.nameEn ?? p.authorName ?? ex.teamName,
      authorNameZh: p.persona?.nameZh ?? p.authorName ?? ex.teamNameZh,
      handle: p.persona?.handle ?? p.authorHandle ?? ex.teamHandle,
      content: removedForTrainee ? "" : p.content,
      scenarioMin: p.scenarioMin,
      mediaCount: p._count.media,
      label: p.label,
      labelReason: p.labelReason,
      labelMin: p.labelMin,
      reach: { views: g.views, likes: p.simLikes + g.likes, reposts: p.simReposts + g.reposts, perHour: g.perHour, damping: g.damping },
      firstFlagMin: flags[0]?.scenarioMin ?? null,
      checks,
      assessments: p.assessments.map((a) => ({
        id: a.id,
        by: a.user.displayName,
        verdict: a.verdict,
        infoType: a.infoType,
        technique: a.technique,
        confidence: a.confidence,
        harm: a.harm,
        actions: a.actions ? a.actions.split(",") : [],
        rationale: a.rationale,
        scenarioMin: a.scenarioMin,
        correct: isControl ? verdictCorrect(a.verdict, p.infoType) : null,
      })),
      counters: [
        ...p.replies.map((r) => ({ id: r.id, by: r.authorUser?.displayName ?? "", kind: "REPLY" as const, content: r.content, scenarioMin: r.scenarioMin })),
        ...p.reposts.map((r) => ({ id: r.id, by: r.authorUser?.displayName ?? "", kind: "QUOTE" as const, content: r.content, scenarioMin: r.scenarioMin })),
      ].sort((a, b) => a.scenarioMin - b.scenarioMin),
      notes: p.notes.map((n) => ({ id: n.id, by: n.user.displayName, lang: n.lang, body: n.body, status: n.status, scenarioMin: n.scenarioMin, decidedMin: n.decidedMin, decidedBy: isControl ? n.decidedBy : null })),
      reports: p.reports.map((r) => ({ id: r.id, by: r.user.displayName, reason: r.reason, detail: r.detail, status: r.status, outcome: r.outcome, scenarioMin: r.scenarioMin, decidedMin: r.decidedMin, decidedBy: isControl ? r.decidedBy : null })),
      injectSerial: isControl ? (p.injectEvent?.inject?.serial ?? null) : null,
      infoType: isControl ? p.infoType : "",
      technique: isControl ? p.technique : "",
      truthEn: isControl ? p.truthEn : "",
      truthZh: isControl ? p.truthZh : "",
      narrative: isControl ? p.narrative : "",
      amplify: isControl ? p.amplify : "",
    };
  });

  const pending = {
    reports: items.reduce((n, i) => n + i.reports.filter((r) => r.status === "PENDING").length, 0),
    notes: items.reduce((n, i) => n + i.notes.filter((r) => r.status === "PROPOSED").length, 0),
  };
  return { clock, platformMode: ex.platformMode, items, pending };
}
