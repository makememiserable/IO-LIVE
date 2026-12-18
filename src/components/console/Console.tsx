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
import type { MediaState } from "@/lib/media";
import { useMediaState } from "../media/useMediaState";
import { ConsoleEmail } from "./ConsoleEmail";
import { ConsolePress } from "./ConsolePress";
import { ConsoleDisinfo } from "../disinfo/ConsoleDisinfo";
import { useDisinfoState } from "../disinfo/useDisinfoState";

export function Console({
  initial,
  initialMedia,
  injects,
  personas,
  claudeOn,
}: {
  initial: ExerciseState;
  initialMedia: MediaState | null;
  injects: ConsoleInject[];
  personas: ConsolePersona[];
  claudeOn: boolean;
}) {
  const t = useTranslations("console");
  const { state, refresh, fetchedAt } = useExerciseState(initial.exercise.id, initial);
  const clock = useLiveClock(state, fetchedAt);
  const [replyTo, setReplyTo] = useState<FeedPost | null>(null);
  const [tab, setTab] = useState<"feed" | "email" | "press" | "disinfo">("feed");
  const media = useMediaState(initial.exercise.id, initialMedia);
  const dis = useDisinfoState(initial.exercise.id, tab === "disinfo" ? 3000 : 8000);
  const td = useTranslations("dis");
  if (!state) return null;
  const drafts = media.state?.threads.reduce((n, th) => n + th.messages.filter((m) => m.status === "DRAFT").length, 0) ?? 0;
  const pressLive = media.state?.press.some((p) => p.status === "LIVE");
  const disPending = (dis.state?.pending.reports ?? 0) + (dis.state?.pending.notes ?? 0);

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
                  {t("activityCounts", { posts: a.posts, emails: a.emails, press: a.pressAnswers })} · {a.lastMin >= 0 ? t("lastPost", { time: clockLabel(a.lastMin) }) : t("none")}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <MselPanel injects={injects} personas={personas} state={state} clock={clock} refresh={refresh} />
      </div>
      <section className="rounded-lg border border-slate-200 bg-white xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
        <div className="sticky top-0 z-10 flex gap-1 border-b border-slate-200 bg-white/95 px-2 pt-2 backdrop-blur">
          {(
            [
              ["feed", t("tabFeed"), null],
              ["email", t("tabEmail"), drafts > 0 ? <span key="d" className="ml-1 rounded-full bg-violet-600 px-1.5 text-[11px] text-white">{drafts}</span> : null],
              ["press", t("tabPress"), pressLive ? <span key="l" className="ml-1 rounded bg-red-600 px-1 text-[10px] text-white">LIVE</span> : null],
              ["disinfo", td("tab"), disPending > 0 ? <span key="p" className="ml-1 rounded-full bg-orange-600 px-1.5 text-[11px] text-white">{disPending}</span> : null],
            ] as const
          ).map(([key, label, badge]) => (
            <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-t px-4 py-2 text-sm font-bold ${tab === key ? "border-b-2 border-sky-500 text-slate-900" : "text-slate-500"}`}>
              {label}
              {badge}
            </button>
          ))}
        </div>
        {tab === "feed" && <FeedTimeline state={state} refresh={refresh} mode="observe" onReplyAsPersona={setReplyTo} />}
        {tab === "email" && media.state && <ConsoleEmail media={media.state} refresh={media.refresh} clock={clock} claudeOn={claudeOn} />}
        {tab === "press" && media.state && <ConsolePress media={media.state} refresh={media.refresh} />}
        {tab === "disinfo" && <ConsoleDisinfo state={state} dis={dis.state} refreshDis={dis.refresh} refreshFeed={refresh} personas={personas} claudeOn={claudeOn} />}
      </section>
      <div className="space-y-4 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:pr-1">
        <LiveInjectPanel state={state} personas={personas} replyTo={replyTo} clearReply={() => setReplyTo(null)} claudeOn={claudeOn} refresh={refresh} />
        <SitrepPanel state={state} />
      </div>
    </div>
  );
}
