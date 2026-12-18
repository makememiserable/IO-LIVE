/**
 * How far a false post spreads over exercise time, and how the team's responses slow it.
 * Pure functions, so the feed, the white cell tracker and the trainees' monitor agree.
 */

/** Likes a post gains on its own at each amplification level: cap A and time constant tau (scenario minutes). */
const GROWTH: Record<string, { cap: number; tau: number }> = {
  NONE: { cap: 0, tau: 1 },
  LOW: { cap: 400, tau: 180 },
  MEDIUM: { cap: 3500, tau: 240 },
  HIGH: { cap: 25000, tau: 300 },
  VIRAL: { cap: 150000, tau: 360 },
};

/** Share of the remaining spread that still happens after each response. Multipliers stack. */
export const DAMPING = { counterPost: 0.6, contextNote: 0.35, labelled: 0.25, removed: 0 } as const;

export type ReachEvents = {
  postedMin: number;
  amplify: string;
  counterMin?: number | null; // first team reply or quote that adds a correction
  noteMin?: number | null; // context note approved
  labelMin?: number | null; // platform labelled or removed it
  label?: string; // NONE | LABELLED | REMOVED
};

export type Reach = { likes: number; reposts: number; views: number; perHour: number; damping: number };

/** Extra likes, reposts and views gained by `clock`, on top of the post's starting engagement. */
export function growth(e: ReachEvents, clock: number): Reach {
  const g = GROWTH[e.amplify] ?? GROWTH.NONE;
  if (!g.cap || clock <= e.postedMin) return { likes: 0, reposts: 0, views: 0, perHour: 0, damping: 1 };
  const changes: { at: number; factor: number }[] = [];
  if (e.counterMin != null) changes.push({ at: e.counterMin, factor: DAMPING.counterPost });
  if (e.noteMin != null) changes.push({ at: e.noteMin, factor: DAMPING.contextNote });
  if (e.labelMin != null && e.label && e.label !== "NONE") changes.push({ at: e.labelMin, factor: e.label === "REMOVED" ? DAMPING.removed : DAMPING.labelled });
  changes.sort((a, b) => a.at - b.at);

  // Integrate the decaying growth rate piece by piece, with the damping in force for each piece.
  const share = (a: number, b: number) => Math.exp(-(a - e.postedMin) / g.tau) - Math.exp(-(b - e.postedMin) / g.tau);
  let likes = 0;
  let m = 1;
  let from = e.postedMin;
  for (const c of changes) {
    const at = Math.min(Math.max(c.at, e.postedMin), clock);
    likes += g.cap * share(from, at) * m;
    m *= c.factor;
    from = at;
  }
  likes += g.cap * share(from, clock) * m;
  const perHour = (g.cap / g.tau) * Math.exp(-(clock - e.postedMin) / g.tau) * m * 60;
  return { likes: Math.round(likes), reposts: Math.round(likes * 0.42), views: Math.round(likes * 38), perHour: Math.round(perHour), damping: m };
}

/** Views for any post: about 30 per like plus a floor from the account's audience. */
export function viewsFor(likes: number, followers: number) {
  return Math.round(likes * 30 + followers * 0.08);
}
