import fs from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import type { ScenarioFile } from "./scenario-schema";
import { SCENARIO_ROOT, sniffMedia } from "./media-files";

/**
 * Upserts a validated scenario package. Re-importing replaces its personas,
 * objectives and injects, so edits to the JSON file take effect.
 * A scenario already used by an exercise is never changed under the people who
 * ran it. If its version is unchanged only persona voices are refreshed; if the
 * version went up, the old edition is archived (slug@version) and the new one imported.
 */
export async function importScenario(db: PrismaClient, s: ScenarioFile) {
  const existing = await db.scenario.findUnique({ where: { slug: s.slug }, include: { _count: { select: { exercises: true } } } });
  let archived: string | null = null;
  if (existing && existing._count.exercises > 0) {
    if (existing.version === s.version) {
      // Voices only change how questions sound, so they may be updated on a used scenario.
      for (const p of s.personas)
        await db.persona.updateMany({ where: { scenarioId: existing.id, key: p.key }, data: { voice: p.voice ?? null } });
      return { slug: s.slug, skipped: true as const, reason: `already used by an exercise (version ${s.version} unchanged)` };
    }
    archived = `${s.slug}@${existing.version}`;
    const clash = await db.scenario.findUnique({ where: { slug: archived } });
    if (clash) archived = `${archived}-${Date.now()}`;
  }
  // Read each media file's real type before touching the database.
  const media = new Map<string, { kind: string; mime: string; bytes: number }>();
  for (const inj of s.injects)
    for (const m of inj.media) {
      const file = path.join(SCENARIO_ROOT, s.slug, "media", m.file);
      const buf = fs.readFileSync(file);
      const sniff = sniffMedia(buf.subarray(0, 32));
      if (!sniff) throw new Error(`${file} is not a supported image or video`);
      media.set(m.file, { kind: sniff.kind, mime: sniff.mime, bytes: buf.length });
    }
  await db.$transaction(async (tx) => {
    if (existing && archived) await tx.scenario.update({ where: { id: existing.id }, data: { slug: archived, archived: true } });
    else if (existing) await tx.scenario.delete({ where: { id: existing.id } });
    const created = await tx.scenario.create({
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
            joined: p.joined ?? null,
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
            disinfoJson: i.disinfo
              ? JSON.stringify({ type: i.disinfo.type, technique: i.disinfo.technique, truthEn: i.disinfo.truth.en, truthZh: i.disinfo.truth["zh-TW"], amplification: i.disinfo.amplification, narrative: i.disinfo.narrative, copies: i.disinfo.copies })
              : "",
          })),
        },
      },
    });
    // One asset per media file an inject uses; the inject keeps the asset ids in order.
    for (const inj of s.injects) {
      if (!inj.media.length) continue;
      const ids: string[] = [];
      for (const m of inj.media) {
        const info = media.get(m.file)!;
        const asset = await tx.mediaAsset.create({
          data: {
            scenarioId: created.id,
            kind: info.kind,
            mime: info.mime,
            bytes: info.bytes,
            storageKey: `scenario/${s.slug}/${m.file}`,
            originalName: m.file,
            altEn: m.alt.en,
            altZh: m.alt["zh-TW"],
            cluesJson: JSON.stringify(m.clues),
          },
        });
        ids.push(asset.id);
      }
      await tx.inject.update({ where: { scenarioId_serial: { scenarioId: created.id, serial: inj.serial } }, data: { mediaJson: JSON.stringify(ids) } });
    }
  });
  return { slug: s.slug, skipped: false as const, archived };
}
