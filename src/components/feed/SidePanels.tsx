"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ExerciseState } from "@/lib/feed";
import { clockLabel, trendingTags } from "./format";

const STATUS_STYLE: Record<string, string> = {
  PLANNED: "bg-slate-200 text-slate-700",
  RUNNING: "bg-emerald-100 text-emerald-800",
  PAUSED: "bg-amber-100 text-amber-900",
  ENDED: "bg-slate-800 text-white",
};

export function ClockCard({ state, clock }: { state: ExerciseState; clock: number }) {
  const t = useTranslations("feed");
  const { status, name, speed } = state.exercise;
  return (
    <div className="rounded-2xl bg-slate-100 p-4">
      <p className="text-[13px] text-slate-500">{t("clock")}</p>
      <p className="font-mono text-3xl font-bold tabular-nums">{clockLabel(clock)}</p>
      <div className="mt-1 flex items-center gap-2 text-[13px]">
        <span className={`rounded px-2 py-0.5 font-medium ${STATUS_STYLE[status] ?? ""}`}>{t(`status.${status as "RUNNING"}`)}</span>
        <span className="text-slate-500">{t("speedX", { speed })}</span>
      </div>
      <p className="mt-2 truncate text-[13px] text-slate-600">{name}</p>
    </div>
  );
}

export function SitrepPanel({ state }: { state: ExerciseState }) {
  const t = useTranslations("feed");
  const locale = useLocale();
  return (
    <div className="rounded-2xl bg-slate-100 p-4">
      <h2 className="text-lg font-extrabold">{t("sitreps")}</h2>
      {state.sitreps.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{t("noSitreps")}</p>
      ) : (
        <ol className="mt-2 max-h-[50vh] space-y-3 overflow-y-auto pr-1">
          {state.sitreps.map((s) => (
            <li key={s.id} className="border-l-2 border-amber-500 pl-3 text-sm">
              <p className="font-mono text-[12px] text-slate-500">{clockLabel(s.scenarioMin)}</p>
              <p className="whitespace-pre-line">{locale === "zh-TW" ? s.contentZh : s.contentEn}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function TrendingPanel({ state }: { state: ExerciseState }) {
  const t = useTranslations("feed");
  const tags = trendingTags(state.posts);
  if (!tags.length) return null;
  return (
    <div className="rounded-2xl bg-slate-100 p-4">
      <h2 className="text-lg font-extrabold">{t("trending")}</h2>
      <ul className="mt-2 space-y-2">
        {tags.map(([tag, n]) => (
          <li key={tag}>
            <p className="font-bold">{tag}</p>
            <p className="text-[13px] text-slate-500">{t("posts", { count: n })}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
