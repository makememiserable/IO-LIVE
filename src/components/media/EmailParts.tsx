"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { InboxMessage, InboxThread, MediaPersona } from "@/lib/media";
import { clockLabel } from "../feed/format";

export const pName = (p: MediaPersona, locale: string) => (locale === "zh-TW" ? p.nameZh : p.nameEn);

/** Deadline status chip for a thread. */
export function DeadlineChip({ thread, clock }: { thread: InboxThread; clock: number }) {
  const t = useTranslations("inbox");
  if (thread.answered && thread.answeredInTime !== null)
    return thread.answeredInTime ? (
      <span className="rounded bg-emerald-100 px-1.5 text-[11px] text-emerald-800">{t("answeredInTime")}</span>
    ) : (
      <span className="rounded bg-orange-100 px-1.5 text-[11px] text-orange-800">{t("answeredLate")}</span>
    );
  if (thread.answered) return <span className="rounded bg-slate-100 px-1.5 text-[11px] text-slate-600">{t("answered")}</span>;
  if (thread.deadlineMin == null) return <span className="rounded bg-slate-100 px-1.5 text-[11px] text-slate-600">{t("waiting")}</span>;
  const left = thread.deadlineMin - clock;
  return left < 0 ? (
    <span className="rounded bg-red-600 px-1.5 text-[11px] font-semibold text-white">{t("overdue")}</span>
  ) : (
    <span className={`rounded px-1.5 text-[11px] ${left < 30 ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{t("dueIn", { time: clockLabel(left).replace("T+", "") })}</span>
  );
}

export function ThreadList({ threads, selected, onSelect, clock }: { threads: InboxThread[]; selected: string | null; onSelect: (id: string) => void; clock: number }) {
  const t = useTranslations("inbox");
  const locale = useLocale();
  if (!threads.length) return <p className="p-4 text-sm text-slate-500">{t("empty")}</p>;
  return (
    <ul>
      {threads.map((th) => (
        <li key={th.id}>
          <button
            type="button"
            onClick={() => onSelect(th.id)}
            className={`w-full border-b border-slate-200 px-3 py-2 text-left hover:bg-slate-50 ${selected === th.id ? "bg-sky-50" : ""}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`truncate text-sm ${th.unread ? "font-bold" : ""}`}>
                {th.unread && <span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-500" />}
                {pName(th.persona, locale)}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">{clockLabel(th.lastMin)}</span>
            </div>
            <p className={`truncate text-[13px] ${th.unread ? "font-semibold" : "text-slate-700"}`}>{locale === "zh-TW" ? th.subjectZh : th.subjectEn}</p>
            <div className="mt-0.5 flex items-center gap-2">
              <DeadlineChip thread={th} clock={clock} />
              {th.injectSerial && <span className="rounded bg-amber-100 px-1 font-mono text-[10px] text-amber-900">{th.injectSerial}</span>}
              {th.messages.some((m) => m.status === "DRAFT") && <span className="rounded bg-violet-100 px-1 text-[10px] text-violet-800">DRAFT</span>}
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function EmailMessageCard({ m, persona, teamLabel, footer }: { m: InboxMessage; persona: MediaPersona; teamLabel: string; footer?: React.ReactNode }) {
  const t = useTranslations("inbox");
  const tp = useTranslations("press");
  const locale = useLocale();
  const [alt, setAlt] = useState(false);
  const incoming = m.direction === "IN";
  return (
    <div className={`rounded-lg border p-3 ${m.status === "DRAFT" ? "border-dashed border-violet-400 bg-violet-50" : incoming ? "border-slate-200 bg-white" : "border-sky-200 bg-sky-50/50"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
        <span>
          <span className="text-slate-500">{t("from")}: </span>
          <b>{incoming ? `${pName(persona, locale)} <${persona.handle.slice(1).toLowerCase()}@press.example>` : teamLabel}</b>
        </span>
        <span className="font-mono text-[11px] text-slate-500">
          {clockLabel(m.scenarioMin)} · {tp(`sources.${m.source as "AI"}`)}
        </span>
      </div>
      {m.status === "DRAFT" && <p className="text-[12px] font-semibold text-violet-800">{t("draft")}</p>}
      {m.writtenBy && <p className="text-[12px] text-slate-500">{t("writtenBy", { name: m.writtenBy })}</p>}
      <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed">{m.body}</p>
      {m.bodyAlt && (
        <button type="button" onClick={() => setAlt(!alt)} className="mt-1 text-[12px] text-sky-700 hover:underline">
          {tp("showTranslation")}
        </button>
      )}
      {alt && m.bodyAlt && <p className="mt-1 whitespace-pre-wrap border-l-2 border-slate-200 pl-2 text-[13px] text-slate-600">{m.bodyAlt}</p>}
      {footer}
    </div>
  );
}
