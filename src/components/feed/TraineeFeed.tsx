"use client";

import { useTranslations } from "next-intl";
import type { ExerciseState } from "@/lib/feed";
import { FeedTimeline } from "./FeedTimeline";
import { ClockCard, SitrepPanel, TrendingPanel } from "./SidePanels";
import { useExerciseState, useLiveClock } from "./useExerciseState";

export function TraineeFeed({ exerciseId, initial }: { exerciseId: string; initial: ExerciseState }) {
  const t = useTranslations("feed");
  const { state, refresh, fetchedAt } = useExerciseState(exerciseId, initial);
  const clock = useLiveClock(state, fetchedAt);
  if (!state) return null;
  const nav = [
    { label: t("home"), active: true },
    { label: t("inbox"), soon: true },
    { label: t("press"), soon: true },
  ];
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-2">
      <nav className="sticky top-8 hidden h-fit w-52 shrink-0 pt-4 md:block">
        <ul className="space-y-1">
          {nav.map((n) => (
            <li key={n.label} className={`rounded-full px-4 py-2 text-lg ${n.active ? "font-bold" : "text-slate-400"}`}>
              {n.label} {n.soon && <span className="ml-1 rounded bg-slate-100 px-1 text-xs">{t("soon")}</span>}
            </li>
          ))}
        </ul>
      </nav>
      <section className="min-h-screen w-full max-w-[600px] border-x border-slate-200 bg-white">
        <h1 className="sticky top-6 z-10 border-b border-slate-200 bg-white/90 px-4 py-3 text-xl font-bold backdrop-blur">{t("home")}</h1>
        <FeedTimeline state={state} refresh={refresh} mode="team" />
      </section>
      <aside className="sticky top-6 hidden h-fit max-h-[calc(100vh-2rem)] w-80 shrink-0 space-y-4 overflow-y-auto pt-4 lg:block">
        <ClockCard state={state} clock={clock} />
        <SitrepPanel state={state} />
        <TrendingPanel state={state} />
      </aside>
    </div>
  );
}
