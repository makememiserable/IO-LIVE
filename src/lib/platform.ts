import { db } from "./db";

/** Scenario minutes the simulated platform takes to decide on a report or a context note. */
export const AUTO_REPORT_DELAY = 45;
export const AUTO_NOTE_DELAY = 30;

const LABEL_FOR: Record<string, string> = {
  FABRICATED: "FALSE",
  MANIPULATED: "MANIPULATED",
  OUT_OF_CONTEXT: "CONTEXT",
  IMPERSONATION: "IMPERSONATION",
  SCAM: "SCAM",
  CONSPIRACY: "FALSE",
  MISLEADING: "CONTEXT",
  HARASSMENT: "FALSE",
};

/** Reports the platform acts on: false or misleading posts, and true information used to harass, impersonate or scam. */
export function platformActs(infoType: string, technique: string) {
  if (!infoType) return false;
  return infoType !== "MAL" || technique === "HARASSMENT" || technique === "IMPERSONATION" || technique === "SCAM";
}

/** What the platform does to a false post it acts on: impersonation and scams come down, the rest get a label. */
export function autoOutcome(technique: string) {
  return { label: technique === "IMPERSONATION" || technique === "SCAM" || technique === "HARASSMENT" ? "REMOVED" : "LABELLED", reason: LABEL_FOR[technique] ?? "FALSE" };
}

/**
 * AUTO platform mode: decides reports and context notes that have waited long enough.
 * Reports on posts the white cell marked false (or harassment, impersonation, scams) are actioned;
 * others are declined. Identical copy-paste posts get the same label, as hash matching would.
 * Notes on false posts are approved; notes on accurate posts are rejected.
 * Called from tick(), so it needs no worker.
 */
export async function runAutoPlatform(exerciseId: string, clock: number) {
  const [reports, notes] = await Promise.all([
    db.platformReport.findMany({ where: { exerciseId, status: "PENDING", scenarioMin: { lte: clock - AUTO_REPORT_DELAY } }, include: { post: true } }),
    db.contextNote.findMany({ where: { exerciseId, status: "PROPOSED", scenarioMin: { lte: clock - AUTO_NOTE_DELAY } }, include: { post: true } }),
  ]);
  const done = new Set<string>();
  for (const r of reports) {
    if (done.has(r.postId)) continue;
    const decidedMin = r.scenarioMin + AUTO_REPORT_DELAY;
    if (platformActs(r.post.infoType, r.post.technique)) {
      done.add(r.postId);
      const o = autoOutcome(r.post.technique);
      const root = r.post.copyOfId ?? r.post.id; // a clone and its original are one campaign
      await db.$transaction([
        db.platformReport.updateMany({ where: { postId: r.postId, status: "PENDING", scenarioMin: { lte: clock - AUTO_REPORT_DELAY } }, data: { status: "ACTIONED", outcome: o.label, decidedBy: "AUTO", decidedMin } }),
        ...(r.post.label === "NONE" || (r.post.label === "LABELLED" && o.label === "REMOVED")
          ? [db.post.updateMany({ where: { OR: [{ id: root }, { copyOfId: root }], label: { not: "REMOVED" } }, data: { label: o.label, labelReason: o.reason, labelMin: decidedMin } })]
          : []),
      ]);
    } else {
      await db.platformReport.update({ where: { id: r.id }, data: { status: "DECLINED", decidedBy: "AUTO", decidedMin } });
    }
  }
  for (const n of notes) {
    const approve = Boolean(n.post.infoType) && n.body.trim().length >= 20;
    const already = approve && (await db.contextNote.findFirst({ where: { postId: n.postId, status: "APPROVED" } }));
    await db.contextNote.update({ where: { id: n.id }, data: { status: approve && !already ? "APPROVED" : "REJECTED", decidedBy: "AUTO", decidedMin: n.scenarioMin + AUTO_NOTE_DELAY } });
  }
}
