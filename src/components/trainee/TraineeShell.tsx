"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import { useTranslations } from "next-intl";
import type { ExerciseState } from "@/lib/feed";
import type { MediaState } from "@/lib/media";
import { useExerciseState, useLiveClock } from "../feed/useExerciseState";
import { useMediaState } from "../media/useMediaState";
import { ClockCard, SitrepPanel, TrendingPanel } from "../feed/SidePanels";

type Ctx = {
  feed: { state: ExerciseState; refresh: () => Promise<void> };
  media: { state: MediaState | null; refresh: () => Promise<void> };
  clock: number;
};
const TraineeContext = createContext<Ctx | null>(null);
export function useTrainee() {
  const c = useContext(TraineeContext);
  if (!c) throw new Error("useTrainee outside TraineeShell");
  return c;
}

export type TraineeTab = "feed" | "inbox" | "press" | "monitor";

/** Shared trainee layout: X-style left nav with badges, page in the middle, clock and SITREPs on the right. */
export function TraineeShell({ exerciseId, initial, initialMedia, active, children }: { exerciseId: string; initial: ExerciseState; initialMedia: MediaState | null; active: TraineeTab; children: React.ReactNode }) {
  const t = useTranslations("feed");
  const tp = useTranslations("press");
  const td = useTranslations("dis");
  const feed = useExerciseState(exerciseId, initial);
  const media = useMediaState(exerciseId, initialMedia, active === "feed" ? 6000 : 3000);
  const clock = useLiveClock(feed.state, feed.fetchedAt);
  if (!feed.state) return null;

  const unread = media.state?.threads.filter((th) => th.unread).length ?? 0;
  const pressLive = media.state?.press.some((p) => p.status !== "CLOSED") ?? false;
  const nav: { tab: TraineeTab; href: string; label: string; badge?: React.ReactNode }[] = [
    { tab: "feed", href: "/trainee/feed", label: t("home") },
    { tab: "inbox", href: "/trainee/inbox", label: t("inbox"), badge: unread > 0 && <span className="ml-2 rounded-full bg-sky-500 px-2 text-xs font-bold text-white">{unread}</span> },
    { tab: "press", href: "/trainee/press", label: t("press"), badge: pressLive && <span className="ml-2 rounded bg-red-600 px-1.5 text-[10px] font-bold text-white">{tp("live")}</span> },
    { tab: "monitor", href: "/trainee/monitor", label: td("monitorNav") },
  ];
  const wideCenter = active !== "feed";
  return (
    <TraineeContext.Provider value={{ feed: { state: feed.state, refresh: feed.refresh }, media, clock }}>
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-2">
        <nav className="sticky top-8 hidden h-fit w-52 shrink-0 pt-4 md:block">
          <ul className="space-y-1">
            {nav.map((n) => (
              <li key={n.tab}>
                <Link href={n.href} className={`flex items-center rounded-full px-4 py-2 text-lg hover:bg-slate-100 ${n.tab === active ? "font-bold" : ""}`}>
                  {n.label}
                  {n.badge}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <section className={`min-h-screen w-full ${wideCenter ? "max-w-[900px]" : "max-w-[600px]"} border-x border-slate-200 bg-white`}>{children}</section>
        <aside className={`sticky top-6 h-fit max-h-[calc(100vh-2rem)] w-80 shrink-0 space-y-4 overflow-y-auto pt-4 ${wideCenter ? "hidden 2xl:block" : "hidden lg:block"}`}>
          <ClockCard state={feed.state} clock={clock} />
          <SitrepPanel state={feed.state} />
          {active === "feed" && <TrendingPanel state={feed.state} />}
        </aside>
      </div>
    </TraineeContext.Provider>
  );
}
