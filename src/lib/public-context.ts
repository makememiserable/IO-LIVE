import { db } from "./db";
import { formatOffset } from "./i18n-helpers";

/** What a journalist could plausibly know: SITREP-level facts the public saw, plus the busiest feed posts and the team's own posts. */
export async function publicContext(exerciseId: string, teamHandle: string) {
  const [sitreps, team, loud] = await Promise.all([
    db.injectEvent.findMany({ where: { exerciseId, channel: "SITREP" }, orderBy: { firedAt: "desc" }, take: 6 }),
    db.post.findMany({ where: { exerciseId, authorUserId: { not: null } }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.post.findMany({ where: { exerciseId, authorUserId: null }, orderBy: [{ simLikes: "desc" }], take: 10, include: { persona: true } }),
  ]);
  const lines = [
    "Situation (as reported publicly):",
    ...sitreps.reverse().map((s) => `- ${formatOffset(Math.floor(s.scenarioMin))} ${s.contentEn}`),
    "",
    `Posts by the JIC account ${teamHandle}:`,
    ...(team.length ? team.reverse().map((p) => `- ${formatOffset(Math.floor(p.scenarioMin))} ${p.content}`) : ["- (none yet)"]),
    "",
    "Most-shared posts on social media:",
    ...loud.map((p) => `- ${p.persona?.handle ?? p.authorHandle}: ${p.content}`),
  ];
  return lines.join("\n");
}
