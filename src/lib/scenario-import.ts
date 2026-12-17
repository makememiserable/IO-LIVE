import type { PrismaClient } from "@prisma/client";
import type { ScenarioFile } from "./scenario-schema";

/**
 * Upserts a validated scenario package. Re-importing replaces its personas,
 * objectives and injects, so edits to the JSON file take effect.
 * Scenarios already used by an exercise are refused, so a past run is never
 * changed under the people who ran it: bump the slug for a new edition.
 */
export async function importScenario(db: PrismaClient, s: ScenarioFile) {
  const existing = await db.scenario.findUnique({ where: { slug: s.slug }, include: { _count: { select: { exercises: true } } } });
  if (existing && existing._count.exercises > 0) {
    // Voices only change how questions sound, so they may be updated on a used scenario.
    for (const p of s.personas)
      await db.persona.updateMany({ where: { scenarioId: existing.id, key: p.key }, data: { voice: p.voice ?? null } });
    return { slug: s.slug, skipped: true as const, reason: "already used by an exercise" };
  }
  await db.$transaction(async (tx) => {
    if (existing) await tx.scenario.delete({ where: { id: existing.id } });
    await tx.scenario.create({
      data: {
        slug: s.slug,
        version: s.version,
        titleEn: s.title.en,
        titleZh: s.title["zh-TW"],
        summaryEn: s.summary.en,
        summaryZh: s.summary["zh-TW"],
        hazard: s.hazard,
        region: s.region,
        durationH: s.durationH,
        objectives: {
          create: s.objectives.map((o) => ({
            key: o.key,
            titleEn: o.title.en,
            titleZh: o.title["zh-TW"],
            measuresEn: o.measures.en.join("\n"),
            measuresZh: o.measures["zh-TW"].join("\n"),
          })),
        },
        personas: {
          create: s.personas.map((p) => ({
            key: p.key,
            handle: p.handle,
            nameEn: p.name.en,
            nameZh: p.name["zh-TW"],
            kind: p.kind,
            bioEn: p.bio.en,
            bioZh: p.bio["zh-TW"],
            primaryLang: p.primaryLang,
            followers: p.followers,
            verified: p.verified,
            behaviorNotes: p.behaviorNotes,
            voice: p.voice ?? null,
          })),
        },
        injects: {
          create: s.injects.map((i) => ({
            serial: i.serial,
            offsetMin: i.offsetMin,
            phase: i.phase,
            channel: i.channel,
            personaKey: i.persona ?? null,
            subjectEn: i.subject?.en ?? null,
            subjectZh: i.subject?.["zh-TW"] ?? null,
            contentEn: i.content.en,
            contentZh: i.content["zh-TW"],
            expectedActionEn: i.expectedAction.en,
            expectedActionZh: i.expectedAction["zh-TW"],
            objectiveKeys: i.objectives.join(","),
            controllerNotes: i.controllerNotes,
            replyDeadlineMin: i.replyDeadlineMin ?? null,
            pressJson: i.press ? JSON.stringify(i.press) : "",
          })),
        },
      },
    });
  });
  return { slug: s.slug, skipped: false as const };
}
