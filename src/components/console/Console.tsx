"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ExerciseState, FeedPost } from "@/lib/feed";
import { useExerciseState, useLiveClock } from "../feed/useExerciseState";
import { FeedTimeline } from "../feed/FeedTimeline";
import { SitrepPanel } from "../feed/SidePanels";
import { clockLabel } from "../feed/format";
import { ExerciseControls } from "./ExerciseControls";
import { MselPanel } from "./MselPanel";
import { LiveInjectPanel } from "./LiveInjectPanel";
import type { ConsoleInject, ConsolePersona } from "./types";

export function Console({
  initial,
  injects,
  personas,
  claudeOn,
}: {
  initial: ExerciseState;
  injects: ConsoleInject[];
  personas: ConsolePersona[];
  claudeOn: boolean;
}) {
  const t = useTranslations("console");
  const { state, refresh, fetchedAt } = useExerciseState(initial.exercise.id, initial);
  const clock = useLiveClock(state, fetchedAt);
  const [replyTo, setReplyTo] = useState<FeedPost | null>(null);
  if (!state) return null;

  return (
    <div className="grid w-full grid-cols-1 gap-4 p-4 xl:grid-cols-[380px_minmax(0,1fr)_380px]">
      <div className="space-y-4 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:pr-1">
        <ExerciseControls state={state} clock={clock} refresh={refresh} />
        <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <h2 className="mb-1 font-bold">{t("activity")}</h2>
          <ul className="space-y-1">
            {state.activity.map((a) => (
              <li key={a.name} className="flex justify-between gap-2">
                <span>{a.name}</span>
                <span className="text-slate-500">
                  {t("teamPosts")}: {a.posts} · {a.lastMin >= 0 ? t("lastPost", { time: clockLabel(a.lastMin) }) : t("none")}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <MselPanel injects={injects} personas={personas} state={state} clock={clock} refresh={refresh} />
      </div>
      <section className="rounded-lg border border-slate-200 bg-white xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
        <h2 className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 px-4 py-3 text-lg font-bold backdrop-blur">{t("liveFeed")}</h2>
        <FeedTimeline state={state} refresh={refresh} mode="observe" onReplyAsPersona={setReplyTo} />
      </section>
      <div className="space-y-4 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:pr-1">
        <LiveInjectPanel state={state} personas={personas} replyTo={replyTo} clearReply={() => setReplyTo(null)} claudeOn={claudeOn} refresh={refresh} />
        <SitrepPanel state={state} />
      </div>
    </div>
  );
}
