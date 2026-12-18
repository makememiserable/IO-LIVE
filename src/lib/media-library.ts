import { db } from "./db";

export type Clue = { en: string; zh: string };
export type Clues = { reverse?: Clue; metadata?: Clue; forensic?: Clue };

export type MediaAssetView = {
  id: string;
  kind: "IMAGE" | "VIDEO";
  url: string;
  name: string;
  bytes: number;
  altEn: string;
  altZh: string;
  clues: Clues;
  source: "UPLOAD" | "SCENARIO";
  usedIn: number; // posts it is attached to
};

/** Scenario files store clues as {en, "zh-TW"}; uploads as {en, zh}. Accept both. */
export function parseClues(json: string): Clues {
  try {
    const raw = JSON.parse(json || "{}") as Record<string, { en?: string; zh?: string; "zh-TW"?: string } | undefined>;
    const out: Clues = {};
    for (const k of ["reverse", "metadata", "forensic"] as const) {
      const c = raw[k];
      if (c && (c.en || c.zh || c["zh-TW"])) out[k] = { en: c.en ?? "", zh: c.zh ?? c["zh-TW"] ?? "" };
    }
    return out;
  } catch {
    return {};
  }
}

type AssetRow = { id: string; kind: string; originalName: string; bytes: number; altEn: string; altZh: string; cluesJson: string; storageKey: string; _count?: { posts: number } };

export function assetView(a: AssetRow): MediaAssetView {
  return {
    id: a.id,
    kind: a.kind as "IMAGE" | "VIDEO",
    url: `/api/media/${a.id}`,
    name: a.originalName,
    bytes: a.bytes,
    altEn: a.altEn,
    altZh: a.altZh,
    clues: parseClues(a.cluesJson),
    source: a.storageKey.startsWith("scenario/") ? "SCENARIO" : "UPLOAD",
    usedIn: a._count?.posts ?? 0,
  };
}

/** The white cell's media library for an exercise: its uploads, then the scenario's own media. */
export async function listMedia(exerciseId: string): Promise<MediaAssetView[]> {
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex) return [];
  const rows = await db.mediaAsset.findMany({
    where: { OR: [{ exerciseId }, { scenarioId: ex.scenarioId }] },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { posts: true } } },
  });
  return rows.map(assetView).sort((a, b) => (a.source === b.source ? 0 : a.source === "UPLOAD" ? -1 : 1));
}
