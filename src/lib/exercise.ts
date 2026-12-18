import { Prisma, type Exercise, type Inject, type Persona } from "@prisma/client";
import { db } from "./db";
import { runAutoPlatform } from "./platform";

/** Current scenario time, in minutes since STARTEX. */
export function scenarioClock(ex: Pick<Exercise, "status" | "clockMin" | "runningSince" | "speed">, now = new Date()): number {
  if (ex.status !== "RUNNING" || !ex.runningSince) return ex.clockMin;
  return ex.clockMin + ((now.getTime() - ex.runningSince.getTime()) / 60000) * ex.speed;
}

/** Deterministic pseudo-random number in [0,1) from a string, so simulated engagement is stable. */
function hash01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const ENGAGEMENT_RATE: Record<string, number> = {
  OFFICIAL: 0.004,
  MEDIA: 0.002,
  JOURNALIST: 0.006,
  CITIZEN: 0.03,
  INFLUENCER: 0.01,
  NGO: 0.008,
  RUMOR: 0.05,
  ADVERSARY: 0.02,
};

/** Simulated likes and reposts for a persona post, scaled to the persona's reach. */
export function simulatedEngagement(p: Pick<Persona, "followers" | "kind">, seed: string) {
  const base = p.followers * (ENGAGEMENT_RATE[p.kind] ?? 0.005) * (0.5 + hash01(seed));
  return { simLikes: Math.round(base), simReposts: Math.round(base * (0.15 + 0.3 * hash01(seed + "r"))) };
}

export type DisinfoMeta = { type: string; technique: string; truthEn: string; truthZh: string; amplification: string; narrative: string; copies?: number };

export function parseDisinfo(json: string): DisinfoMeta | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as DisinfoMeta;
  } catch {
    return null;
  }
}

const COPY_NAMES = ["Ming", "Hui", "Yu", "Chen", "Ting", "Wen", "Jia", "Hao", "Lan", "Kuo", "Pei", "Shu", "Rui", "An", "Hsin", "Mei", "Tsai", "Lin", "Fang", "Yi"];

/** Copy-paste campaign: identical posts from new, low-follower accounts within minutes. */
function copyPosts(exerciseId: string, injectEventId: string, copyOfId: string, dis: DisinfoMeta, content: string, lang: string, clock: number, serial: string) {
  return Array.from({ length: dis.copies ?? 0 }, (_, i) => {
    const name = COPY_NAMES[(i * 7 + serial.length) % COPY_NAMES.length];
    const num = String(1000 + ((i * 7919 + clock * 13) % 9000)).slice(0, 4);
    return {
      exerciseId,
      injectEventId,
      copyOfId,
      authorName: `${name}${num}`,
      authorHandle: `@${name}${name === "An" ? "_" : ""}${num}_tw_EX`,
      authorJoined: "2026-12",
      authorFollowers: 3 + ((i * 17) % 60),
      lang,
      content,
      scenarioMin: clock + 1 + i * 0.7,
      simLikes: (i * 13) % 9,
      simReposts: (i * 5) % 4,
      infoType: dis.type,
      technique: dis.technique,
      truthEn: dis.truthEn,
      truthZh: dis.truthZh,
      narrative: `Copy ${i + 1} of the ${serial} campaign. ${dis.narrative}`.trim(),
    };
  });
}

export type InjectOverride = { contentEn?: string; contentZh?: string; note?: string };

function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/**
 * Releases a scripted MSEL inject into an exercise. Safe to call twice: the
 * second call finds the existing release (unique on exercise + inject).
 */
export async function releaseInject(
  ex: Exercise,
  inject: Inject,
  firedBy: string,
  override: InjectOverride = {},
): Promise<{ released: boolean }> {
  const clock = scenarioClock(ex);
  const contentEn = override.contentEn?.trim() || inject.contentEn;
  const contentZh = override.contentZh?.trim() || inject.contentZh;
  try {
    await db.$transaction(async (tx) => {
      const ev = await tx.injectEvent.create({
        data: {
          exerciseId: ex.id,
          injectId: inject.id,
          firedBy,
          scenarioMin: clock,
          channel: inject.channel,
          titleEn: inject.subjectEn,
          titleZh: inject.subjectZh,
          contentEn,
          contentZh,
          note: override.note ?? "",
        },
      });
      if (inject.channel === "EMAIL" && inject.personaKey) {
        const persona = await tx.persona.findUnique({ where: { scenarioId_key: { scenarioId: inject.scenarioId, key: inject.personaKey } } });
        if (persona) {
          const zhFirst = persona.primaryLang === "zh-TW";
          await tx.emailThread.create({
            data: {
              exerciseId: ex.id,
              personaId: persona.id,
              subjectEn: inject.subjectEn ?? "(no subject)",
              subjectZh: inject.subjectZh ?? "（無主旨）",
              injectEventId: ev.id,
              deadlineMin: inject.replyDeadlineMin ? clock + inject.replyDeadlineMin : null,
              messages: {
                create: { direction: "IN", source: "SCRIPTED", lang: persona.primaryLang, body: zhFirst ? contentZh : contentEn, bodyAlt: zhFirst ? contentEn : contentZh, scenarioMin: clock },
              },
            },
          });
        }
      }
      if (inject.channel === "PRESS") {
        const press = inject.pressJson ? (JSON.parse(inject.pressJson) as { attendees: string[]; questions: unknown[] }) : { attendees: inject.personaKey ? [inject.personaKey] : [], questions: [] };
        await tx.pressSession.create({
          data: {
            exerciseId: ex.id,
            injectEventId: ev.id,
            titleEn: `Press conference (${inject.serial})`,
            titleZh: `記者會（${inject.serial}）`,
            briefEn: contentEn,
            briefZh: contentZh,
            attendees: press.attendees.join(","),
            scriptJson: JSON.stringify(press.questions),
          },
        });
      }
      if (inject.channel === "FEED" && inject.personaKey) {
        const persona = await tx.persona.findUnique({ where: { scenarioId_key: { scenarioId: inject.scenarioId, key: inject.personaKey } } });
        if (persona) {
          const zhFirst = persona.primaryLang === "zh-TW";
          const dis = parseDisinfo(inject.disinfoJson);
          const assetIds = (JSON.parse(inject.mediaJson || "[]") as string[]).slice(0, 4);
          const main = await tx.post.create({
            data: {
              exerciseId: ex.id,
              personaId: persona.id,
              lang: persona.primaryLang,
              content: zhFirst ? contentZh : contentEn,
              contentAlt: zhFirst ? contentEn : contentZh,
              injectEventId: ev.id,
              scenarioMin: clock,
              ...simulatedEngagement(persona, ex.id + inject.serial),
              ...(dis && { infoType: dis.type, technique: dis.technique, truthEn: dis.truthEn, truthZh: dis.truthZh, narrative: dis.narrative, amplify: dis.amplification }),
              media: { create: assetIds.map((assetId, position) => ({ assetId, position })) },
            },
          });
          if (dis?.copies) await tx.post.createMany({ data: copyPosts(ex.id, ev.id, main.id, dis, zhFirst ? contentZh : contentEn, persona.primaryLang, clock, inject.serial) });
        }
      }
    });
    return { released: true };
  } catch (e) {
    if (isUniqueViolation(e)) return { released: false };
    throw e;
  }
}

/**
 * Releases every MSEL inject whose time has come. Called whenever anyone polls
 * the exercise, so no background worker is needed.
 */
export async function tick(exerciseId: string) {
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || ex.status !== "RUNNING") return ex;
  const clock = scenarioClock(ex);
  const due = await db.inject.findMany({
    where: { scenarioId: ex.scenarioId, offsetMin: { lte: clock }, events: { none: { exerciseId: ex.id } } },
    orderBy: { offsetMin: "asc" },
  });
  for (const inj of due) await releaseInject(ex, inj, "SYSTEM");
  if (ex.platformMode === "AUTO") await runAutoPlatform(ex.id, clock);
  return ex;
}

/** The exercise a trainee should see: their most recent one that is not ended. */
export async function activeExerciseFor(userId: string) {
  return db.exercise.findFirst({
    where: { status: { in: ["RUNNING", "PAUSED", "PLANNED"] }, participants: { some: { userId } } },
    orderBy: { createdAt: "desc" },
  });
}
