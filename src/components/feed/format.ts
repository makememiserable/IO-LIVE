export function clockLabel(min: number) {
  const m = Math.max(0, Math.floor(min));
  return `T+${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function compactCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

const AVATAR: Record<string, string> = {
  OFFICIAL: "bg-blue-700",
  MEDIA: "bg-red-700",
  JOURNALIST: "bg-rose-500",
  CITIZEN: "bg-emerald-600",
  INFLUENCER: "bg-fuchsia-600",
  NGO: "bg-teal-700",
  RUMOR: "bg-orange-600",
  ADVERSARY: "bg-zinc-700",
  ADHOC: "bg-zinc-500",
  TEAM: "bg-slate-900",
};
export const avatarColor = (kind: string) => AVATAR[kind] ?? "bg-slate-500";

export function initials(name: string) {
  const clean = name.replace(/\(.*?\)|（.*?）/g, "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (/[㐀-鿿]/.test(clean)) return clean.replace(/\s/g, "").slice(0, 2);
  return (words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "");
}

/** Hashtags across posts, most used first. */
export function trendingTags(posts: { content: string }[], top = 6) {
  const counts = new Map<string, number>();
  for (const p of posts) for (const tag of p.content.match(/#[\p{L}\p{N}_]+/gu) ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
}
