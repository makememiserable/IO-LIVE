"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { DisItem } from "@/lib/disinfo";
import { useTrainee } from "../trainee/TraineeShell";
import { useDisinfoState } from "./useDisinfoState";
import { AssessPanel, StatusChip } from "../feed/AssessPanel";
import { clockLabel, compactCount } from "../feed/format";

/** The team's board of posts it is working on: verdicts, responses, platform decisions and reach. */
export function TraineeMonitor() {
  const t = useTranslations("dis");
  const locale = useLocale();
  const { feed } = useTrainee();
  const router = useRouter();
  const { state, refresh } = useDisinfoState(feed.state.exercise.id, 4000);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ? feed.state.posts.find((p) => p.id === openId) ?? null : null;
  const items = state?.items ?? [];

  return (
    <div>
      <h1 className="sticky top-6 z-10 border-b border-slate-200 bg-white/90 px-4 py-3 text-xl font-bold backdrop-blur">{t("monitorTitle")}</h1>
      <p className="border-b border-slate-200 px-4 py-3 text-[14px] text-slate-600">{t("monitorIntro")}</p>
      {!state ? (
        <p className="px-4 py-10 text-center text-slate-500">…</p>
      ) : items.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-500">{t("monitorEmpty")}</p>
      ) : (
        <ul>
          {items.map((it) => (
            <MonitorRow key={it.postId} item={it} zh={locale === "zh-TW"} onOpen={feed.state.posts.some((p) => p.id === it.postId) ? () => setOpenId(it.postId) : undefined} />
          ))}
        </ul>
      )}
      {open && (
        <AssessPanel
          key={open.id}
          post={open}
          refresh={async () => {
            await Promise.all([refresh(), feed.refresh()]);
          }}
          onClose={() => setOpenId(null)}
          onCounter={(p, kind) => {
            setOpenId(null);
            router.push(`/trainee/feed?respond=${encodeURIComponent(p.id)}&kind=${kind}`);
          }}
        />
      )}
    </div>
  );
}

function MonitorRow({ item: it, zh, onOpen }: { item: DisItem; zh: boolean; onOpen?: () => void }) {
  const t = useTranslations("dis");
  const latest = it.assessments[it.assessments.length - 1];
  const spreading = it.label !== "REMOVED" && it.reach.perHour > 0;
  return (
    <li className="border-b border-slate-200 px-4 py-3 text-[14px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate"><b>{zh ? it.authorNameZh : it.authorName}</b> <span className="text-slate-500">{it.handle} · {clockLabel(it.scenarioMin)}</span></p>
          <p className="line-clamp-2 text-slate-700">{it.content || t("removedNotice")}{it.mediaCount > 0 && ` 📎${it.mediaCount}`}</p>
        </div>
        {onOpen && <button type="button" onClick={onOpen} className="shrink-0 rounded-full border border-slate-300 px-3 py-1 text-[13px] font-semibold hover:bg-slate-50">{t("open")}</button>}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-600">
        <span>👁 {compactCount(it.reach.views)} {spreading ? <span className="text-red-700">▲ {t("perHour", { count: compactCount(it.reach.perHour * 38) })}</span> : <span className="text-emerald-700">■ {t("notSpreading")}</span>}</span>
        {latest && <span>⚑ {t(`verdict.${latest.verdict}` as "verdict.FALSE")} ({latest.by}, {clockLabel(latest.scenarioMin)})</span>}
        <span>✍️ {it.counters.length ? t("countered", { time: clockLabel(it.counters[0].scenarioMin) }) : t("notCountered")}</span>
        {it.notes.map((n) => <span key={n.id}>👥 <StatusChip status={n.status} /></span>)}
        {it.reports.map((r) => <span key={r.id}>🚩 <StatusChip status={r.status} outcome={r.outcome} /></span>)}
        {it.label !== "NONE" && <span className="font-semibold">{it.label === "REMOVED" ? t("removedShort") : t("labelledShort")}</span>}
      </div>
    </li>
  );
}
