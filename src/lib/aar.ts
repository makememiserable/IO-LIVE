import { db } from "./db";
import { scenarioClock } from "./exercise";
import { growth } from "./reach";
import { verdictCorrect } from "./disinfo";
import { parseClues, type Clues } from "./media-library";

/**
 * After-action review: everything the white cell needs to debrief an exercise,
 * computed from what happened (no extra logging needed during the exercise).
 */

const FALSEISH = new Set(["FALSE", "MISLEADING"]);

export type AarDisRow = {
  postId: string;
  serial: string | null;
  handle: string;
  author: string;
  content: string;
  postedMin: number;
  infoType: string;
  technique: string;
  truthEn: string;
  truthZh: string;
  narrative: string;
  amplify: string;
  media: { id: string; kind: string; altEn: string; altZh: string; clues: Clues }[];
  copies: number;
  firstAssessMin: number | null;
  detectedMin: number | null; // first assessment calling it false or misleading
  verdicts: { correct: number; wrong: number; unsure: number };
  firstVerdictCorrect: boolean | null;
  counterMin: number | null;
  reportMin: number | null;
  noteMin: number | null; // context note approved
  label: string;
  labelMin: number | null;
  checks: number;
  views: number;
  potentialViews: number;
  preventedPct: number | null;
  amplified: number; // plain team reposts and trainee likes of the post or its copies
};

export type AarEmailRow = {
  threadId: string;
  journalist: string;
  journalistZh: string;
  subjectEn: string;
  subjectZh: string;
  receivedMin: number | null;
  deadlineMin: number | null;
  firstReplyMin: number | null;
  onTime: boolean | null; // null when there is no deadline or no reply yet
  replies: number;
  by: string[];
};

export type AarPressRow = { sessionId: string; titleEn: string; titleZh: string; status: string; questions: number; answers: number; startMin: number | null; endMin: number | null; by: string[] };

export type AarInjectLink = {
  serial: string;
  channel: string;
  offsetMin: number;
  expectedEn: string;
  expectedZh: string;
  releasedMin: number | null;
  responseMin: number | null; // first team action that answers this inject
};

export type AarObjective = {
  key: string;
  titleEn: string;
  titleZh: string;
  measuresEn: string[];
  measuresZh: string[];
  injects: AarInjectLink[];
  rating: string;
  observations: string;
};

export type AarTrainee = { userId: string; name: string; posts: number; emails: number; pressAnswers: number; assessments: number; correct: number; checks: number; reports: number; notes: number };

export type AarEvent = { min: number; kind: string; actor: string; textEn: string; textZh: string };

export type AarData = {
  exercise: {
    id: string;
    name: string;
    status: string;
    scenarioEn: string;
    scenarioZh: string;
    scenarioVersion: string;
    startedAt: string | null;
    endedAt: string | null;
    clock: number;
    teamHandle: string;
    summary: string;
    sustain: string;
    improve: string;
    debriefOpen: boolean;
  };
  metrics: {
    injectsReleased: number;
    injectsTotal: number;
    teamPosts: number;
    falsePosts: number;
    detected: number;
    countered: number;
    meanDetectMin: number | null;
    meanCounterMin: number | null;
    verdictsJudged: number;
    verdictsCorrect: number;
    preventedPct: number | null;
    amplifications: number;
    emails: number;
    emailsAnswered: number;
    emailsOnTime: number;
    emailsWithDeadline: number;
    pressQuestions: number;
    pressAnswers: number;
  };
  disinfo: AarDisRow[];
  emails: AarEmailRow[];
  press: AarPressRow[];
  objectives: AarObjective[];
  trainees: AarTrainee[];
  timeline: AarEvent[];
};

const snip = (s: string, n = 140) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const minOf = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? Math.min(...v) : null;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export async function buildAar(exerciseId: string): Promise<AarData | null> {
  const ex = await db.exercise.findUnique({
    where: { id: exerciseId },
    include: {
      scenario: { include: { objectives: { orderBy: { key: "asc" } }, injects: { orderBy: { offsetMin: "asc" } } } },
      participants: { include: { user: { select: { id: true, displayName: true } } } },
      evaluations: true,
    },
  });
  if (!ex) return null;
  const clock = scenarioClock(ex);
  const who = { select: { displayName: true } } as const;

  const [events, posts, likes, assessments, checks, reports, notes, threads, sessions] = await Promise.all([
    db.injectEvent.findMany({ where: { exerciseId }, include: { inject: { select: { serial: true } } }, orderBy: { scenarioMin: "asc" } }),
    db.post.findMany({
      where: { exerciseId },
      select: {
        id: true, personaId: true, authorUserId: true, authorName: true, authorHandle: true, content: true, scenarioMin: true, parentId: true, repostOfId: true,
        copyOfId: true, injectEventId: true, infoType: true, technique: true, truthEn: true, truthZh: true, narrative: true, amplify: true, label: true,
        labelReason: true, labelMin: true, persona: { select: { handle: true, nameEn: true } }, authorUser: who,
        media: { orderBy: { position: "asc" }, select: { asset: { select: { id: true, kind: true, altEn: true, altZh: true, cluesJson: true } } } },
      },
      orderBy: { scenarioMin: "asc" },
    }),
    db.postLike.findMany({ where: { post: { exerciseId, infoType: { not: "" } }, user: { role: "TRAINEE" } }, select: { postId: true } }),
    db.assessment.findMany({ where: { exerciseId }, include: { user: who }, orderBy: { scenarioMin: "asc" } }),
    db.verificationCheck.findMany({ where: { exerciseId }, select: { postId: true, userId: true } }),
    db.platformReport.findMany({ where: { exerciseId }, include: { user: who }, orderBy: { scenarioMin: "asc" } }),
    db.contextNote.findMany({ where: { exerciseId }, include: { user: who }, orderBy: { scenarioMin: "asc" } }),
    db.emailThread.findMany({ where: { exerciseId }, include: { persona: true, messages: { orderBy: { scenarioMin: "asc" }, include: { authorUser: who } } } }),
    db.pressSession.findMany({ where: { exerciseId }, include: { turns: { where: { status: "DONE" }, orderBy: { scenarioMin: "asc" }, include: { authorUser: who } } } }),
  ]);

  const byId = new Map(posts.map((p) => [p.id, p]));
  const serialOfEvent = new Map(events.map((e) => [e.id, e.inject?.serial ?? null]));
  const teamPosts = posts.filter((p) => p.authorUserId && p.content);

  // ------------------------------------------------------------ disinformation
  const disMain = posts.filter((p) => p.infoType && !p.copyOfId && !p.authorUserId);
  const disinfo: AarDisRow[] = disMain.map((p) => {
    const family = new Set([p.id, ...posts.filter((c) => c.copyOfId === p.id).map((c) => c.id)]);
    const clones = posts.filter((c) => family.has(c.id));
    const as = assessments.filter((a) => family.has(a.postId));
    const judged = as.map((a) => verdictCorrect(a.verdict, p.infoType));
    const counters = teamPosts.filter((t) => (t.parentId && family.has(t.parentId)) || (t.repostOfId && family.has(t.repostOfId)));
    const approved = notes.find((n) => family.has(n.postId) && n.status === "APPROVED");
    // The platform may have acted on a clone the team reported rather than on the original.
    const acted = p.label !== "NONE" ? p : clones.filter((c) => c.label !== "NONE" && c.labelMin != null).sort((a, b) => a.labelMin! - b.labelMin!)[0] ?? p;
    const counterMin = minOf(counters.map((c) => c.scenarioMin));
    const noteMin = approved ? (approved.decidedMin ?? approved.scenarioMin) : null;
    const actual = growth({ postedMin: p.scenarioMin, amplify: p.amplify, counterMin, noteMin, labelMin: acted.labelMin, label: acted.label }, clock);
    const potential = growth({ postedMin: p.scenarioMin, amplify: p.amplify }, clock);
    const amplified =
      posts.filter((t) => t.authorUserId && !t.content && t.repostOfId && family.has(t.repostOfId)).length + likes.filter((l) => family.has(l.postId)).length;
    return {
      postId: p.id,
      serial: p.injectEventId ? (serialOfEvent.get(p.injectEventId) ?? null) : null,
      handle: p.persona?.handle ?? p.authorHandle ?? "",
      author: p.persona?.nameEn ?? p.authorName ?? "",
      content: snip(p.content, 220),
      postedMin: p.scenarioMin,
      infoType: p.infoType,
      technique: p.technique,
      truthEn: p.truthEn,
      truthZh: p.truthZh,
      narrative: p.narrative,
      amplify: p.amplify,
      media: p.media.map((m) => ({ id: m.asset.id, kind: m.asset.kind, altEn: m.asset.altEn, altZh: m.asset.altZh, clues: parseClues(m.asset.cluesJson) })),
      copies: family.size - 1,
      firstAssessMin: as[0]?.scenarioMin ?? null,
      detectedMin: as.find((a) => FALSEISH.has(a.verdict))?.scenarioMin ?? null,
      verdicts: { correct: judged.filter((j) => j === true).length, wrong: judged.filter((j) => j === false).length, unsure: judged.filter((j) => j === null).length },
      firstVerdictCorrect: judged.find((j) => j !== null) ?? null,
      counterMin,
      reportMin: reports.find((r) => family.has(r.postId))?.scenarioMin ?? null,
      noteMin,
      label: acted.label,
      labelMin: acted.labelMin,
      checks: checks.filter((c) => family.has(c.postId)).length,
      views: actual.views,
      potentialViews: potential.views,
      preventedPct: potential.views > 0 ? Math.max(0, 1 - actual.views / potential.views) : null,
      amplified,
    };
  });

  // ------------------------------------------------------------ journalists
  const emails: AarEmailRow[] = threads
    .map((th) => {
      const inbound = th.messages.find((m) => m.direction === "IN" && m.status === "SENT");
      const out = th.messages.filter((m) => m.direction === "OUT" && m.status === "SENT");
      const firstReplyMin = out[0]?.scenarioMin ?? null;
      return {
        threadId: th.id,
        journalist: th.persona.nameEn,
        journalistZh: th.persona.nameZh,
        subjectEn: th.subjectEn,
        subjectZh: th.subjectZh,
        receivedMin: inbound?.scenarioMin ?? null,
        deadlineMin: th.deadlineMin,
        firstReplyMin,
        onTime: th.deadlineMin != null && firstReplyMin != null ? firstReplyMin <= th.deadlineMin : th.deadlineMin != null && clock > th.deadlineMin ? false : null,
        replies: out.length,
        by: [...new Set(out.map((m) => m.authorUser?.displayName ?? "").filter(Boolean))],
      };
    })
    .sort((a, b) => (a.receivedMin ?? 0) - (b.receivedMin ?? 0));

  const press: AarPressRow[] = sessions.map((s) => {
    const q = s.turns.filter((t) => t.role === "JOURNALIST");
    const a = s.turns.filter((t) => t.role === "SPOKESPERSON" && t.source === "TEAM");
    return {
      sessionId: s.id,
      titleEn: s.titleEn,
      titleZh: s.titleZh,
      status: s.status,
      questions: q.length,
      answers: a.length,
      startMin: s.turns[0]?.scenarioMin ?? null,
      endMin: s.turns.at(-1)?.scenarioMin ?? null,
      by: [...new Set(a.map((t) => t.authorUser?.displayName ?? "").filter(Boolean))],
    };
  });

  // ------------------------------------------------------------ objectives
  const eventByInject = new Map(events.filter((e) => e.injectId).map((e) => [e.injectId!, e]));
  const responseFor = (injectId: string, channel: string): number | null => {
    const ev = eventByInject.get(injectId);
    if (!ev) return null;
    if (channel === "FEED") {
      const ids = new Set(posts.filter((p) => p.injectEventId === ev.id).map((p) => p.id));
      return minOf([
        ...teamPosts.filter((t) => (t.parentId && ids.has(t.parentId)) || (t.repostOfId && ids.has(t.repostOfId))).map((t) => t.scenarioMin),
        ...assessments.filter((a) => ids.has(a.postId)).map((a) => a.scenarioMin),
        ...reports.filter((r) => ids.has(r.postId)).map((r) => r.scenarioMin),
      ]);
    }
    if (channel === "EMAIL") {
      const th = threads.find((t) => t.injectEventId === ev.id);
      return th?.messages.find((m) => m.direction === "OUT" && m.status === "SENT")?.scenarioMin ?? null;
    }
    if (channel === "PRESS") {
      const s = sessions.find((x) => x.injectEventId === ev.id);
      return s?.turns.find((t) => t.role === "SPOKESPERSON" && t.source === "TEAM")?.scenarioMin ?? null;
    }
    // SITREP: the team's next public post shows they used it
    return teamPosts.find((t) => t.scenarioMin >= ev.scenarioMin)?.scenarioMin ?? null;
  };
  const evals = new Map(ex.evaluations.map((e) => [e.objectiveKey, e]));
  const objectives: AarObjective[] = ex.scenario.objectives.map((o) => ({
    key: o.key,
    titleEn: o.titleEn,
    titleZh: o.titleZh,
    measuresEn: o.measuresEn.split("\n").filter(Boolean),
    measuresZh: o.measuresZh.split("\n").filter(Boolean),
    injects: ex.scenario.injects
      .filter((i) => i.objectiveKeys.split(",").map((k) => k.trim()).includes(o.key))
      .map((i) => ({
        serial: i.serial,
        channel: i.channel,
        offsetMin: i.offsetMin,
        expectedEn: i.expectedActionEn,
        expectedZh: i.expectedActionZh,
        releasedMin: eventByInject.get(i.id)?.scenarioMin ?? null,
        responseMin: responseFor(i.id, i.channel),
      })),
    rating: evals.get(o.key)?.rating ?? "",
    observations: evals.get(o.key)?.observations ?? "",
  }));

  // ------------------------------------------------------------ trainees
  const trainees: AarTrainee[] = ex.participants
    .map(({ user }) => {
      const mine = assessments.filter((a) => a.userId === user.id);
      return {
        userId: user.id,
        name: user.displayName,
        posts: teamPosts.filter((p) => p.authorUserId === user.id).length,
        emails: threads.reduce((n, th) => n + th.messages.filter((m) => m.direction === "OUT" && m.status === "SENT" && m.authorUserId === user.id).length, 0),
        pressAnswers: sessions.reduce((n, s) => n + s.turns.filter((t) => t.role === "SPOKESPERSON" && t.authorUserId === user.id).length, 0),
        assessments: mine.length,
        correct: mine.filter((a) => verdictCorrect(a.verdict, byId.get(a.postId)?.infoType ?? "") === true).length,
        checks: checks.filter((c) => c.userId === user.id).length,
        reports: reports.filter((r) => r.userId === user.id).length,
        notes: notes.filter((n) => n.userId === user.id).length,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // ------------------------------------------------------------ timeline
  const handleOf = (id: string) => {
    const p = byId.get(id);
    return p ? (p.persona?.handle ?? p.authorHandle ?? ex.teamHandle) : "";
  };
  const timeline: AarEvent[] = [
    ...events.map((e) => ({
      min: e.scenarioMin,
      kind: `INJECT_${e.channel}`,
      actor: e.inject?.serial ?? "LIVE",
      textEn: snip(e.titleEn ? `${e.titleEn}: ${e.contentEn}` : e.contentEn),
      textZh: snip(e.titleZh ? `${e.titleZh}：${e.contentZh}` : e.contentZh),
    })),
    ...posts
      .filter((p) => !p.authorUserId && !p.injectEventId && !p.copyOfId && p.content && p.infoType)
      .map((p) => ({ min: p.scenarioMin, kind: "LIVE_DISINFO", actor: handleOf(p.id), textEn: snip(p.content), textZh: snip(p.content) })),
    ...teamPosts.map((p) => {
      const target = p.parentId ?? p.repostOfId;
      const prefix = target ? `${p.parentId ? "↩" : "❝"} ${handleOf(target)}: ` : "";
      return { min: p.scenarioMin, kind: p.parentId ? "TEAM_REPLY" : p.repostOfId ? "TEAM_QUOTE" : "TEAM_POST", actor: p.authorUser?.displayName ?? "", textEn: snip(prefix + p.content), textZh: snip(prefix + p.content) };
    }),
    ...assessments.map((a) => ({ min: a.scenarioMin, kind: "ASSESSMENT", actor: a.user.displayName, textEn: `${a.verdict} · ${handleOf(a.postId)}`, textZh: `${a.verdict} · ${handleOf(a.postId)}` })),
    ...reports.map((r) => ({ min: r.scenarioMin, kind: "REPORT", actor: r.user.displayName, textEn: `${r.reason} · ${handleOf(r.postId)} → ${r.status}`, textZh: `${r.reason} · ${handleOf(r.postId)} → ${r.status}` })),
    ...notes.map((n) => ({ min: n.scenarioMin, kind: "CONTEXT_NOTE", actor: n.user.displayName, textEn: snip(`${handleOf(n.postId)}: ${n.body} → ${n.status}`), textZh: snip(`${handleOf(n.postId)}：${n.body} → ${n.status}`) })),
    ...posts
      .filter((p) => p.labelMin != null && p.label !== "NONE" && !p.copyOfId)
      .map((p) => ({ min: p.labelMin!, kind: "PLATFORM", actor: "Platform", textEn: `${p.label} (${p.labelReason}) · ${handleOf(p.id)}`, textZh: `${p.label} (${p.labelReason}) · ${handleOf(p.id)}` })),
    ...threads.flatMap((th) =>
      th.messages
        .filter((m) => m.direction === "OUT" && m.status === "SENT")
        .map((m) => ({ min: m.scenarioMin, kind: "EMAIL_REPLY", actor: m.authorUser?.displayName ?? "", textEn: snip(`→ ${th.persona.nameEn}: ${m.body}`), textZh: snip(`→ ${th.persona.nameZh}：${m.body}`) })),
    ),
    ...sessions.flatMap((s) =>
      s.turns
        .filter((t) => t.role === "SPOKESPERSON" && t.source === "TEAM")
        .map((t) => ({ min: t.scenarioMin, kind: "PRESS_ANSWER", actor: t.authorUser?.displayName ?? "", textEn: snip(t.text), textZh: snip(t.text) })),
    ),
  ].sort((a, b) => a.min - b.min);

  // ------------------------------------------------------------ headline numbers
  const detect = disinfo.filter((d) => d.detectedMin != null).map((d) => d.detectedMin! - d.postedMin);
  const counter = disinfo.filter((d) => d.counterMin != null).map((d) => d.counterMin! - d.postedMin);
  const pot = disinfo.reduce((n, d) => n + d.potentialViews, 0);
  const act = disinfo.reduce((n, d) => n + d.views, 0);
  const judgedAll = assessments.map((a) => verdictCorrect(a.verdict, byId.get(a.postId)?.infoType ?? "")).filter((j) => j !== null);
  const withDeadline = emails.filter((e) => e.deadlineMin != null);

  return {
    exercise: {
      id: ex.id,
      name: ex.name,
      status: ex.status,
      scenarioEn: ex.scenario.titleEn,
      scenarioZh: ex.scenario.titleZh,
      scenarioVersion: ex.scenario.version,
      startedAt: ex.startedAt?.toISOString() ?? null,
      endedAt: ex.endedAt?.toISOString() ?? null,
      clock,
      teamHandle: ex.teamHandle,
      summary: ex.aarSummary,
      sustain: ex.aarSustain,
      improve: ex.aarImprove,
      debriefOpen: ex.debriefOpen,
    },
    metrics: {
      injectsReleased: events.filter((e) => e.injectId).length,
      injectsTotal: ex.scenario.injects.length,
      teamPosts: teamPosts.length,
      falsePosts: disinfo.length,
      detected: detect.length,
      countered: counter.length,
      meanDetectMin: mean(detect),
      meanCounterMin: mean(counter),
      verdictsJudged: judgedAll.length,
      verdictsCorrect: judgedAll.filter(Boolean).length,
      preventedPct: pot > 0 ? Math.max(0, 1 - act / pot) : null,
      amplifications: disinfo.reduce((n, d) => n + d.amplified, 0),
      emails: emails.length,
      emailsAnswered: emails.filter((e) => e.firstReplyMin != null).length,
      emailsOnTime: withDeadline.filter((e) => e.onTime === true).length,
      emailsWithDeadline: withDeadline.length,
      pressQuestions: press.reduce((n, p) => n + p.questions, 0),
      pressAnswers: press.reduce((n, p) => n + p.answers, 0),
    },
    disinfo,
    emails,
    press,
    objectives,
    trainees,
    timeline,
  };
}

/** Timeline as CSV (UTF-8 with BOM so Excel shows Chinese correctly). */
export function timelineCsv(data: AarData, zh: boolean) {
  const esc = (s: string) => `"${s.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
  const hhmm = (m: number) => `T+${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
  const rows = [["time", "scenario_min", "kind", "actor", "text"].join(",")];
  for (const e of data.timeline) rows.push([hhmm(e.min), e.min.toFixed(1), e.kind, esc(e.actor), esc(zh ? e.textZh : e.textEn)].join(","));
  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}
