"use client";

import { useLocale, useTranslations } from "next-intl";
import type { AarData } from "@/lib/aar";
import { clockLabel, compactCount } from "../feed/format";

export type DebriefData = Pick<AarData, "metrics" | "disinfo"> & { name: string; sustain: string; improve: string };

const CLUE_KEYS = ["reverse", "metadata", "forensic"] as const;

export function TraineeDebrief({ data }: { data: DebriefData }) {
  const t = useTranslations("aar");
  const td = useTranslations("dis");
  const zh = useLocale() === "zh-TW";
  const m = data.metrics;
  const dur = (min: number | null) => {
    if (min == null) return "—";
    const x = Math.max(0, Math.round(min));
    return x < 60 ? t("durMin", { m: x }) : t("durHM", { h: Math.floor(x / 60), m: x % 60 });
  };
  const lines = (s: string) => s.split("\n").map((x) => x.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
  return (
    <div className="mt-5 space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [t("m.detected"), `${m.detected}/${m.falsePosts}`],
          [t("m.countered"), `${m.countered}/${m.falsePosts}`],
          [t("m.accuracy"), m.verdictsJudged ? `${Math.round((m.verdictsCorrect / m.verdictsJudged) * 100)}%` : "—"],
          [t("m.prevented"), m.preventedPct == null ? "—" : `${Math.round(m.preventedPct * 100)}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      {(data.sustain || data.improve) && (
        <div className="grid gap-3 md:grid-cols-2">
          {([["sustain", data.sustain, "border-emerald-300 bg-emerald-50"], ["improve", data.improve, "border-amber-300 bg-amber-50"]] as const).map(([k, v, cls]) => (
            <div key={k} className={`rounded-lg border p-4 ${cls}`}>
              <h2 className="font-semibold">{t(k)}</h2>
              <ul className="mt-1 list-disc pl-5 text-sm">{lines(v).map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          ))}
        </div>
      )}

      <h2 className="text-lg font-bold">{t("debriefPosts", { n: data.disinfo.length })}</h2>
      <ol className="space-y-4">
        {data.disinfo.map((d) => (
          <li key={d.postId} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-slate-500">{clockLabel(d.postedMin)}</span>
              <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-800">{td(`infoTypeShort.${d.infoType as "MIS"}`)}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5">{td(`technique.${d.technique as "FABRICATED"}`)}</span>
              {d.copies > 0 && <span className="rounded bg-orange-100 px-1.5 py-0.5 text-orange-800">{t("copiesN", { n: d.copies })}</span>}
            </div>
            <p className="mt-2 font-semibold">{d.author} <span className="font-normal text-slate-500">{d.handle}</span></p>
            <p className="text-slate-800">{d.content}</p>
            {d.media.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {d.media.map((x) =>
                  x.kind === "VIDEO" ? (
                    <video key={x.id} src={`/api/media/${x.id}`} controls preload="metadata" className="h-40 rounded border border-slate-200 bg-black" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={x.id} src={`/api/media/${x.id}`} alt={zh ? x.altZh : x.altEn} className="h-40 rounded border border-slate-200 object-cover" />
                  ),
                )}
              </div>
            )}
            <div className="mt-3 rounded border border-emerald-300 bg-emerald-50 p-3 text-sm">
              <p><span className="font-semibold">{t("truth")}:</span> {zh ? d.truthZh : d.truthEn}</p>
              {d.media.flatMap((x) => CLUE_KEYS.filter((k) => x.clues[k]).map((k) => (
                <p key={x.id + k} className="mt-1"><span className="font-semibold">{td(`check.${k.toUpperCase() as "REVERSE"}`)}:</span> {zh ? x.clues[k]!.zh : x.clues[k]!.en}</p>
              )))}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs md:grid-cols-5">
              <div><dt className="text-slate-500">{t("col.detect")}</dt><dd className={d.detectedMin == null ? "text-red-700" : ""}>{d.detectedMin != null ? dur(d.detectedMin - d.postedMin) : t("missed")}</dd></div>
              <div><dt className="text-slate-500">{t("col.counter")}</dt><dd className={d.counterMin == null ? "text-red-700" : ""}>{d.counterMin != null ? dur(d.counterMin - d.postedMin) : t("none")}</dd></div>
              <div><dt className="text-slate-500">{t("col.verdict")}</dt><dd>{d.firstVerdictCorrect == null ? "—" : d.firstVerdictCorrect ? `✅ ${t("right")}` : `❌ ${t("wrong")}`}</dd></div>
              <div><dt className="text-slate-500">{t("col.reach")}</dt><dd>{compactCount(d.views)} / {compactCount(d.potentialViews)}</dd></div>
              <div><dt className="text-slate-500">{t("col.prevented")}</dt><dd className="font-semibold">{d.preventedPct == null ? "—" : `${Math.round(d.preventedPct * 100)}%`}</dd></div>
            </dl>
            {d.amplified > 0 && <p className="mt-2 text-xs font-semibold text-red-700">⚠ {t("amplifiedWarn", { n: d.amplified })}</p>}
          </li>
        ))}
      </ol>
      <p className="text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t("marking")}</p>
    </div>
  );
}
