"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { AarData, AarObjective } from "@/lib/aar";
import { saveAarNotes, saveEvaluation, setDebriefOpen } from "@/app/actions/aar";
import { clockLabel, compactCount } from "../feed/format";

const RATING_STYLE: Record<string, string> = {
  MET: "bg-emerald-100 text-emerald-800 border-emerald-300",
  PARTIAL: "bg-amber-100 text-amber-800 border-amber-300",
  NOT_MET: "bg-red-100 text-red-800 border-red-300",
  "": "bg-slate-100 text-slate-600 border-slate-300",
};

function useDur() {
  const t = useTranslations("aar");
  return (min: number | null | undefined) => {
    if (min == null) return "—";
    const m = Math.max(0, Math.round(min));
    return m < 60 ? t("durMin", { m }) : t("durHM", { h: Math.floor(m / 60), m: m % 60 });
  };
}

const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);

function Tile({ label, value, sub, tone = "slate" }: { label: string; value: string; sub?: string; tone?: "slate" | "good" | "bad" | "warn" }) {
  const toneCls = { slate: "text-slate-900", good: "text-emerald-700", bad: "text-red-700", warn: "text-amber-700" }[tone];
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${toneCls}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function Section({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className="aar-section mt-8">
      <h2 className="text-lg font-bold">{title}</h2>
      {intro && <p className="mt-0.5 max-w-4xl text-sm text-slate-600">{intro}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ObjectiveCard({ o, exerciseId }: { o: AarObjective; exerciseId: string }) {
  const t = useTranslations("aar");
  const zh = useLocale() === "zh-TW";
  const dur = useDur();
  const [rating, setRating] = useState(o.rating);
  const [obs, setObs] = useState(o.observations);
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const dirty = rating !== o.rating || obs !== o.observations;
  async function save() {
    setState("saving");
    const r = await saveEvaluation({ exerciseId, objectiveKey: o.key, rating: rating as "", observations: obs });
    setState(r.ok ? "saved" : "error");
  }
  const released = o.injects.filter((i) => i.releasedMin != null);
  const answered = released.filter((i) => i.responseMin != null);
  return (
    <div className="aar-section rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="font-mono text-xs text-slate-500">{o.key}</span>
          <h3 className="font-semibold">{zh ? o.titleZh : o.titleEn}</h3>
        </div>
        <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${RATING_STYLE[rating]}`}>{t(`rating.${rating || "NONE"}`)}</span>
      </div>
      <ul className="mt-2 list-disc pl-5 text-sm text-slate-700">
        {(zh ? o.measuresZh : o.measuresEn).map((m, i) => <li key={i}>{m}</li>)}
      </ul>
      <p className="mt-3 text-xs font-semibold text-slate-500">{t("linkedInjects", { answered: answered.length, released: released.length, total: o.injects.length })}</p>
      <table className="mt-1 w-full text-left text-xs">
        <tbody>
          {o.injects.map((i) => (
            <tr key={i.serial} className="border-t border-slate-100 align-top">
              <td className="py-1 pr-2 font-mono whitespace-nowrap">{i.serial}</td>
              <td className="py-1 pr-2 whitespace-nowrap text-slate-500">{i.channel}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{i.releasedMin != null ? clockLabel(i.releasedMin) : <span className="text-slate-400">{t("notReleased")}</span>}</td>
              <td className="py-1 pr-2 whitespace-nowrap">
                {i.releasedMin == null ? "" : i.responseMin != null ? (
                  <span className="text-emerald-700">{t("respondedIn", { d: dur(i.responseMin - i.releasedMin) })}</span>
                ) : (
                  <span className="text-red-700">{t("noResponse")}</span>
                )}
              </td>
              <td className="py-1 text-slate-600">{zh ? i.expectedZh : i.expectedEn}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 grid gap-2 print:hidden md:grid-cols-[180px_1fr]">
        <select value={rating} onChange={(e) => { setRating(e.target.value); setState(""); }} className="h-fit rounded border border-slate-300 bg-white px-2 py-1 text-sm">
          {(["", "MET", "PARTIAL", "NOT_MET"] as const).map((r) => <option key={r} value={r}>{t(`rating.${r || "NONE"}`)}</option>)}
        </select>
        <textarea value={obs} onChange={(e) => { setObs(e.target.value); setState(""); }} rows={3} maxLength={4000} placeholder={t("observationsPh")} className="rounded border border-slate-300 px-2 py-1 text-sm" />
      </div>
      {obs && <p className="mt-2 hidden whitespace-pre-wrap text-sm print:block">{obs}</p>}
      <div className="mt-2 flex items-center gap-3 print:hidden">
        <button onClick={save} disabled={!dirty && state !== "error"} className="rounded bg-slate-900 px-3 py-1 text-sm font-semibold text-white disabled:opacity-40">{t("save")}</button>
        {state === "saving" && <span className="text-xs text-slate-500">{t("saving")}</span>}
        {state === "saved" && <span className="text-xs text-emerald-700">{t("saved")}</span>}
        {state === "error" && <span className="text-xs text-red-700">{t("saveFailed")}</span>}
      </div>
    </div>
  );
}

function LessonsEditor({ data }: { data: AarData }) {
  const t = useTranslations("aar");
  const [v, setV] = useState({ summary: data.exercise.summary, sustain: data.exercise.sustain, improve: data.exercise.improve });
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const field = (k: keyof typeof v, label: string, ph: string) => (
    <label className="block text-sm">
      <span className="font-semibold">{label}</span>
      <textarea value={v[k]} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setState(""); }} rows={k === "summary" ? 4 : 5} maxLength={6000} placeholder={ph} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 print:hidden" />
      <span className="hidden whitespace-pre-wrap print:block">{v[k] || "—"}</span>
    </label>
  );
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      {field("summary", t("summary"), t("summaryPh"))}
      <div className="grid gap-3 md:grid-cols-2">
        {field("sustain", t("sustain"), t("sustainPh"))}
        {field("improve", t("improve"), t("improvePh"))}
      </div>
      <div className="flex items-center gap-3 print:hidden">
        <button
          onClick={async () => {
            setState("saving");
            const r = await saveAarNotes({ exerciseId: data.exercise.id, ...v });
            setState(r.ok ? "saved" : "error");
          }}
          className="rounded bg-slate-900 px-3 py-1 text-sm font-semibold text-white"
        >
          {t("save")}
        </button>
        {state === "saved" && <span className="text-xs text-emerald-700">{t("saved")}</span>}
        {state === "error" && <span className="text-xs text-red-700">{t("saveFailed")}</span>}
      </div>
    </div>
  );
}

const KIND_GROUPS: Record<string, string[]> = {
  INJECTS: ["INJECT_FEED", "INJECT_EMAIL", "INJECT_PRESS", "INJECT_SITREP", "LIVE_DISINFO"],
  TEAM: ["TEAM_POST", "TEAM_REPLY", "TEAM_QUOTE", "EMAIL_REPLY", "PRESS_ANSWER"],
  COUNTER: ["ASSESSMENT", "REPORT", "CONTEXT_NOTE", "PLATFORM"],
};

const KIND_STYLE: Record<string, string> = {
  INJECT_FEED: "bg-sky-100 text-sky-800",
  INJECT_EMAIL: "bg-rose-100 text-rose-800",
  INJECT_PRESS: "bg-purple-100 text-purple-800",
  INJECT_SITREP: "bg-slate-200 text-slate-800",
  LIVE_DISINFO: "bg-orange-100 text-orange-800",
  TEAM_POST: "bg-emerald-100 text-emerald-800",
  TEAM_REPLY: "bg-emerald-100 text-emerald-800",
  TEAM_QUOTE: "bg-emerald-100 text-emerald-800",
  EMAIL_REPLY: "bg-emerald-100 text-emerald-800",
  PRESS_ANSWER: "bg-emerald-100 text-emerald-800",
  ASSESSMENT: "bg-amber-100 text-amber-800",
  REPORT: "bg-amber-100 text-amber-800",
  CONTEXT_NOTE: "bg-amber-100 text-amber-800",
  PLATFORM: "bg-zinc-200 text-zinc-800",
};

function Timeline({ data }: { data: AarData }) {
  const t = useTranslations("aar");
  const zh = useLocale() === "zh-TW";
  const [group, setGroup] = useState<"ALL" | keyof typeof KIND_GROUPS>("ALL");
  const rows = useMemo(() => (group === "ALL" ? data.timeline : data.timeline.filter((e) => KIND_GROUPS[group].includes(e.kind))), [data.timeline, group]);
  return (
    <div>
      <div className="flex flex-wrap gap-1 print:hidden">
        {(["ALL", "INJECTS", "TEAM", "COUNTER"] as const).map((g) => (
          <button key={g} onClick={() => setGroup(g)} className={`rounded-full border px-3 py-0.5 text-xs ${group === g ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}>
            {t(`group.${g}`)}
          </button>
        ))}
      </div>
      <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <tbody>
            {rows.map((e, i) => (
              <tr key={i} className="border-t border-slate-100 align-top first:border-t-0">
                <td className="py-1 pl-3 pr-2 font-mono whitespace-nowrap text-slate-500">{clockLabel(e.min)}</td>
                <td className="py-1 pr-2 whitespace-nowrap"><span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${KIND_STYLE[e.kind] ?? "bg-slate-100"}`}>{t(`kind.${e.kind}`)}</span></td>
                <td className="py-1 pr-2 whitespace-nowrap font-medium">{e.actor}</td>
                <td className="py-1 pr-3 text-slate-700">{zh ? e.textZh : e.textEn}</td>
              </tr>
            ))}
            {!rows.length && <tr><td className="p-3 text-slate-500">{t("nothingYet")}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AarReport({ data }: { data: AarData }) {
  const t = useTranslations("aar");
  const td = useTranslations("dis");
  const locale = useLocale();
  const zh = locale === "zh-TW";
  const dur = useDur();
  const router = useRouter();
  const [debrief, setDebrief] = useState(data.exercise.debriefOpen);
  const [debriefErr, setDebriefErr] = useState("");
  const { exercise: ex, metrics: m } = data;
  const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—");
  const ended = ex.status === "ENDED";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("title")}</p>
          <h1 className="text-2xl font-bold">{ex.name}</h1>
          <p className="text-sm text-slate-600">
            {zh ? ex.scenarioZh : ex.scenarioEn} · v{ex.scenarioVersion} · {t(`status.${ex.status}`)} · {t("ranTo", { clock: clockLabel(ex.clock) })}
          </p>
          <p className="text-xs text-slate-500">{t("dates", { start: fmtDate(ex.startedAt), end: fmtDate(ex.endedAt) })}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/control/exercises/${ex.id}`} className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm">{t("backToConsole")}</Link>
          <button onClick={() => window.print()} className="rounded bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white">{t("print")}</button>
          <a href={`/api/exercises/${ex.id}/aar?format=csv&lang=${locale}`} className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm">{t("csv")}</a>
          <a href={`/api/exercises/${ex.id}/aar?format=json`} className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm">{t("json")}</a>
        </div>
      </div>

      {!ended && <p className="mt-4 rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900 print:hidden">{t("liveWarning")}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm print:hidden">
        <span className="font-semibold">{t("debriefTitle")}</span>
        <span className="text-slate-600">{debrief ? t("debriefOn") : ended ? t("debriefOff") : t("debriefAfterEnd")}</span>
        <button
          disabled={!ended}
          onClick={async () => {
            const r = await setDebriefOpen(ex.id, !debrief);
            if (r.ok) {
              setDebrief(!debrief);
              setDebriefErr("");
              router.refresh();
            } else setDebriefErr(t("saveFailed"));
          }}
          className="rounded border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
        >
          {debrief ? t("debriefClose") : t("debriefOpen")}
        </button>
        {debriefErr && <span className="text-xs text-red-700">{debriefErr}</span>}
      </div>

      <Section title={t("headline")}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label={t("m.injects")} value={`${m.injectsReleased}/${m.injectsTotal}`} sub={t("m.teamPosts", { n: m.teamPosts })} />
          <Tile label={t("m.detected")} value={`${m.detected}/${m.falsePosts}`} sub={t("m.meanDetect", { d: dur(m.meanDetectMin) })} tone={m.falsePosts && m.detected === m.falsePosts ? "good" : m.detected < m.falsePosts / 2 ? "bad" : "warn"} />
          <Tile label={t("m.countered")} value={`${m.countered}/${m.falsePosts}`} sub={t("m.meanCounter", { d: dur(m.meanCounterMin) })} tone={m.falsePosts && m.countered === m.falsePosts ? "good" : m.countered < m.falsePosts / 2 ? "bad" : "warn"} />
          <Tile label={t("m.accuracy")} value={m.verdictsJudged ? pct(m.verdictsCorrect / m.verdictsJudged) : "—"} sub={t("m.accuracySub", { c: m.verdictsCorrect, n: m.verdictsJudged })} />
          <Tile label={t("m.prevented")} value={pct(m.preventedPct)} sub={t("m.preventedSub")} tone={m.preventedPct == null ? "slate" : m.preventedPct >= 0.5 ? "good" : "warn"} />
          <Tile label={t("m.amplified")} value={String(m.amplifications)} sub={t("m.amplifiedSub")} tone={m.amplifications ? "bad" : "good"} />
          <Tile label={t("m.emails")} value={`${m.emailsAnswered}/${m.emails}`} sub={t("m.onTime", { c: m.emailsOnTime, n: m.emailsWithDeadline })} />
          <Tile label={t("m.press")} value={`${m.pressAnswers}`} sub={t("m.pressSub", { q: m.pressQuestions })} />
        </div>
      </Section>

      <Section title={t("disTitle")} intro={t("disIntro")}>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="p-2">{t("col.post")}</th>
                <th className="p-2">{t("col.posted")}</th>
                <th className="p-2">{t("col.detect")}</th>
                <th className="p-2">{t("col.counter")}</th>
                <th className="p-2">{t("col.verdict")}</th>
                <th className="p-2">{t("col.platform")}</th>
                <th className="p-2">{t("col.reach")}</th>
                <th className="p-2">{t("col.prevented")}</th>
              </tr>
            </thead>
            <tbody>
              {data.disinfo.map((d) => (
                <tr key={d.postId} className="border-t border-slate-100 align-top">
                  <td className="max-w-[340px] p-2">
                    <p className="font-mono text-[10px] text-slate-500">
                      {d.serial ?? t("live")} · {td(`infoTypeShort.${d.infoType as "MIS"}`)} · {td(`technique.${d.technique as "FABRICATED"}`)}
                      {d.media.length > 0 && ` · 📎${d.media.length}`}
                      {d.copies > 0 && ` · ×${d.copies + 1}`}
                    </p>
                    <p className="font-semibold">{d.handle}</p>
                    <p className="text-slate-700">{d.content}</p>
                    {(zh ? d.truthZh : d.truthEn) && <p className="mt-1 rounded bg-emerald-50 p-1 text-emerald-900">{t("truth")}: {zh ? d.truthZh : d.truthEn}</p>}
                    {d.amplified > 0 && <p className="mt-1 font-semibold text-red-700">⚠ {t("amplifiedWarn", { n: d.amplified })}</p>}
                  </td>
                  <td className="p-2 font-mono whitespace-nowrap">{clockLabel(d.postedMin)}</td>
                  <td className="p-2 whitespace-nowrap">{d.detectedMin != null ? dur(d.detectedMin - d.postedMin) : <span className="text-red-700">{t("missed")}</span>}</td>
                  <td className="p-2 whitespace-nowrap">{d.counterMin != null ? dur(d.counterMin - d.postedMin) : <span className="text-red-700">{t("none")}</span>}</td>
                  <td className="p-2 whitespace-nowrap">
                    {d.firstVerdictCorrect == null ? "—" : d.firstVerdictCorrect ? "✅" : "❌"}
                    <span className="ml-1 text-slate-500">{d.verdicts.correct}/{d.verdicts.correct + d.verdicts.wrong}</span>
                    {d.checks > 0 && <p className="text-slate-500">{t("checksN", { n: d.checks })}</p>}
                  </td>
                  <td className="p-2">
                    {d.reportMin != null && <p>{t("reportedAt", { d: dur(d.reportMin - d.postedMin) })}</p>}
                    {d.noteMin != null && <p>{t("noteAt", { d: dur(d.noteMin - d.postedMin) })}</p>}
                    {d.label !== "NONE" && <p className="font-semibold">{t(`label.${d.label as "LABELLED"}`)}</p>}
                    {d.reportMin == null && d.noteMin == null && d.label === "NONE" && "—"}
                  </td>
                  <td className="p-2 whitespace-nowrap tabular-nums">
                    {compactCount(d.views)}
                    <span className="text-slate-400"> / {compactCount(d.potentialViews)}</span>
                  </td>
                  <td className="p-2 font-semibold tabular-nums">{pct(d.preventedPct)}</td>
                </tr>
              ))}
              {!data.disinfo.length && <tr><td colSpan={8} className="p-3 text-slate-500">{t("nothingYet")}</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t("mediaTitle")}>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr><th className="p-2">{t("col.email")}</th><th className="p-2">{t("col.received")}</th><th className="p-2">{t("col.firstReply")}</th><th className="p-2">{t("col.deadline")}</th></tr>
              </thead>
              <tbody>
                {data.emails.map((e) => (
                  <tr key={e.threadId} className="border-t border-slate-100 align-top">
                    <td className="p-2"><p className="font-semibold">{zh ? e.journalistZh : e.journalist}</p><p className="text-slate-600">{zh ? e.subjectZh : e.subjectEn}</p>{e.by.length > 0 && <p className="text-slate-400">{e.by.join(", ")}</p>}</td>
                    <td className="p-2 font-mono whitespace-nowrap">{e.receivedMin != null ? clockLabel(e.receivedMin) : "—"}</td>
                    <td className="p-2 whitespace-nowrap">{e.firstReplyMin != null && e.receivedMin != null ? dur(e.firstReplyMin - e.receivedMin) : <span className="text-red-700">{t("none")}</span>}</td>
                    <td className="p-2 whitespace-nowrap">{e.onTime == null ? "—" : e.onTime ? <span className="text-emerald-700">{t("onTime")}</span> : <span className="text-red-700">{t("late")}</span>}</td>
                  </tr>
                ))}
                {!data.emails.length && <tr><td colSpan={4} className="p-3 text-slate-500">{t("nothingYet")}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr><th className="p-2">{t("col.press")}</th><th className="p-2">{t("col.when")}</th><th className="p-2">{t("col.qa")}</th></tr>
              </thead>
              <tbody>
                {data.press.map((p) => (
                  <tr key={p.sessionId} className="border-t border-slate-100 align-top">
                    <td className="p-2"><p className="font-semibold">{zh ? p.titleZh : p.titleEn}</p>{p.by.length > 0 && <p className="text-slate-400">{p.by.join(", ")}</p>}</td>
                    <td className="p-2 font-mono whitespace-nowrap">{p.startMin != null ? `${clockLabel(p.startMin)}–${clockLabel(p.endMin ?? p.startMin)}` : "—"}</td>
                    <td className="p-2 whitespace-nowrap">{t("qa", { q: p.questions, a: p.answers })}</td>
                  </tr>
                ))}
                {!data.press.length && <tr><td colSpan={3} className="p-3 text-slate-500">{t("nothingYet")}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      <Section title={t("objectivesTitle")} intro={t("objectivesIntro")}>
        <div className="grid gap-4 lg:grid-cols-2">
          {data.objectives.map((o) => <ObjectiveCard key={o.key} o={o} exerciseId={ex.id} />)}
        </div>
      </Section>

      <Section title={t("traineesTitle")}>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                {(["name", "posts", "emails", "pressAnswers", "assessments", "checks", "reports", "notes"] as const).map((k) => <th key={k} className="p-2">{t(`tcol.${k}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.trainees.map((u) => (
                <tr key={u.userId} className="border-t border-slate-100 tabular-nums">
                  <td className="p-2 font-semibold">{u.name}</td>
                  <td className="p-2">{u.posts}</td>
                  <td className="p-2">{u.emails}</td>
                  <td className="p-2">{u.pressAnswers}</td>
                  <td className="p-2">{u.assessments}{u.assessments > 0 && <span className="text-slate-500"> ({t("correctN", { n: u.correct })})</span>}</td>
                  <td className="p-2">{u.checks}</td>
                  <td className="p-2">{u.reports}</td>
                  <td className="p-2">{u.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t("lessonsTitle")}>
        <LessonsEditor data={data} />
      </Section>

      <Section title={t("timelineTitle")} intro={t("timelineIntro", { n: data.timeline.length })}>
        <Timeline data={data} />
      </Section>

      <p className="mt-8 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t("marking")}</p>
    </div>
  );
}
