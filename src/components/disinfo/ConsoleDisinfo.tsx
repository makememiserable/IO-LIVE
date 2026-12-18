"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { DisinfoState, DisItem } from "@/lib/disinfo";
import type { MediaAssetView } from "@/lib/media-library";
import type { ExerciseState } from "@/lib/feed";
import { AMPLIFY_LEVELS, INFO_TYPES, LABEL_REASONS, MAX_MEDIA_PER_POST, TECHNIQUES } from "@/lib/constants";
import { botAmplify, decideNote, decideReport, listMediaAction, postDisinfo, setAmplify, setPlatformMode, setPostLabel } from "@/app/actions/disinfo";
import { draftWithClaude, translateText } from "@/app/actions/control";
import type { ConsolePersona } from "../console/types";
import { StatusChip } from "../feed/AssessPanel";
import { clockLabel, compactCount } from "../feed/format";
import { MediaLibrary, Thumb, Uploader } from "./MediaLibrary";

type Lang = "en" | "zh-TW";
const AD_HOC = "__adhoc__";
const input = "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm";
const small = "rounded border border-slate-300 px-2 py-0.5 text-[12px] hover:bg-slate-50 disabled:opacity-50";

/** A handle that looks like the real one at a glance: O becomes 0, l becomes I, or an extra underscore. */
export function lookalikeHandle(h: string) {
  if (/O/.test(h)) return h.replace("O", "0");
  if (/o/.test(h)) return h.replace("o", "0");
  if (/l/.test(h)) return h.replace("l", "I");
  return h.replace(/_EX$/, "__EX");
}

function Composer({ exerciseId, personas, claudeOn, live, assets, setAssets, onPosted }: { exerciseId: string; personas: ConsolePersona[]; claudeOn: boolean; live: boolean; assets: MediaAssetView[]; setAssets: (fn: (a: MediaAssetView[]) => MediaAssetView[]) => void; onPosted: () => void }) {
  const t = useTranslations("dis");
  const tc = useTranslations("console");
  const locale = useLocale();
  const name = (p: ConsolePersona) => (locale === "zh-TW" ? p.nameZh : p.nameEn);
  const adversary = personas.find((p) => p.kind === "RUMOR" || p.kind === "ADVERSARY");
  const [personaId, setPersonaId] = useState(adversary?.id ?? personas[0]?.id ?? AD_HOC);
  const [adName, setAdName] = useState("");
  const [adHandle, setAdHandle] = useState("@");
  const [adJoined, setAdJoined] = useState("2026-12");
  const [adFollowers, setAdFollowers] = useState(120);
  const [lang, setLang] = useState<Lang>("zh-TW");
  const [text, setText] = useState("");
  const [alt, setAlt] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [isDis, setIsDis] = useState(true);
  const [infoType, setInfoType] = useState<(typeof INFO_TYPES)[number]>("DIS");
  const [technique, setTechnique] = useState<(typeof TECHNIQUES)[number]>("FABRICATED");
  const [truthEn, setTruthEn] = useState("");
  const [truthZh, setTruthZh] = useState("");
  const [narrative, setNarrative] = useState("");
  const [amplify, setAmp] = useState<(typeof AMPLIFY_LEVELS)[number]>("MEDIUM");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  function impersonate(id: string) {
    const p = personas.find((x) => x.id === id);
    if (!p) return;
    setPersonaId(AD_HOC);
    setAdName(locale === "zh-TW" ? p.nameZh : p.nameEn);
    setAdHandle(lookalikeHandle(p.handle));
    setAdJoined("2026-12");
    setAdFollowers(85);
    setTechnique("IMPERSONATION");
    setLang(p.primaryLang as Lang);
  }

  function togglePick(id: string) {
    setPicked((xs) => {
      if (xs.includes(id)) return xs.filter((x) => x !== id);
      const a = assets.find((x) => x.id === id);
      const videos = xs.filter((x) => assets.find((y) => y.id === x)?.kind === "VIDEO").length;
      if (xs.length >= MAX_MEDIA_PER_POST || (a?.kind === "VIDEO" && videos >= 1)) return xs;
      return [...xs, id];
    });
  }

  async function draft() {
    setBusy(true);
    setMsg(null);
    const instruction = [
      isDis ? `Write a ${infoType === "MIS" ? "misinformation (false, but shared in good faith)" : infoType === "MAL" ? "malinformation (true detail used to cause harm)" : "disinformation (deliberately false)"} post using the technique: ${technique.replace(/_/g, " ").toLowerCase()}.` : "Write a post.",
      narrative && `Narrative and intent: ${narrative}`,
      picked.length ? `The post carries ${picked.length} attached photo/video item(s): ${picked.map((id) => assets.find((a) => a.id === id)?.altEn || "media").join("; ")}. Refer to it the way such a post would.` : "",
      isDis && truthEn ? `The truth trainees should uncover (do not state it): ${truthEn}` : "",
      "Include the realistic warning signs a careful reader could spot.",
    ]
      .filter(Boolean)
      .join("\n");
    const r = await draftWithClaude({ exerciseId, personaId: personaId === AD_HOC ? undefined : personaId, adHocKind: personaId === AD_HOC ? `${adName || "anonymous account"} (${adHandle})` : undefined, instruction, count: 1 });
    setBusy(false);
    if (r.ok && r.data[0]) {
      setText(r.data[0].text);
      setAlt(r.data[0].translation);
      setLang(r.data[0].lang);
    } else setMsg(r.ok ? t("errors.invalid") : r.error);
  }

  async function translate() {
    setBusy(true);
    const r = await translateText(text, lang === "zh-TW" ? "en" : "zh-TW");
    setBusy(false);
    if (r.ok) setAlt(r.data);
    else setMsg(r.error);
  }

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const adhoc = personaId === AD_HOC;
    const r = await postDisinfo({
      exerciseId,
      personaId: adhoc ? undefined : personaId,
      authorName: adhoc ? adName : undefined,
      authorHandle: adhoc ? adHandle : undefined,
      authorJoined: adhoc ? adJoined : undefined,
      authorFollowers: adhoc ? adFollowers : undefined,
      lang,
      content: text,
      contentAlt: alt || undefined,
      assetIds: picked,
      disinfo: isDis ? { infoType, technique, truthEn, truthZh, narrative, amplify } : undefined,
    });
    setBusy(false);
    if (r.ok) {
      setText("");
      setAlt("");
      setPicked([]);
      setMsg(tc("posted"));
      onPosted();
    } else setMsg(t.has(`errors.${r.error}`) ? t(`errors.${r.error}` as "errors.invalid") : r.error);
  }

  return (
    <form onSubmit={publish} className="space-y-2 rounded-lg border border-red-200 bg-red-50/40 p-3">
      <h2 className="font-bold">{t("composerTitle")}</h2>
      <p className="text-[12px] text-slate-600">{t("composerHelp")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-[13px]">
          {tc("asPersona")}
          <select value={personaId} onChange={(e) => setPersonaId(e.target.value)} className={input}>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>{name(p)} {p.handle}</option>
            ))}
            <option value={AD_HOC}>{tc("adHoc")}</option>
          </select>
        </label>
        <label className="block text-[13px]">
          {t("impersonate")}
          <select value="" onChange={(e) => impersonate(e.target.value)} className={input}>
            <option value="">{t("impersonatePick")}</option>
            {personas.filter((p) => p.kind === "OFFICIAL" || p.kind === "MEDIA" || p.kind === "NGO" || p.kind === "JOURNALIST").map((p) => (
              <option key={p.id} value={p.id}>{name(p)} {p.handle}</option>
            ))}
          </select>
        </label>
      </div>
      {personaId === AD_HOC && (
        <div className="grid grid-cols-2 gap-2 text-[13px]">
          <input value={adName} onChange={(e) => setAdName(e.target.value)} placeholder={tc("adHocName")} aria-label={tc("adHocName")} className={input} />
          <input value={adHandle} onChange={(e) => setAdHandle(e.target.value)} placeholder={tc("adHocHandle")} aria-label={tc("adHocHandle")} className={input} />
          <label>{t("joined")}<input value={adJoined} onChange={(e) => setAdJoined(e.target.value)} placeholder="2026-12" className={input} /></label>
          <label>{t("followers")}<input type="number" min={0} value={adFollowers} onChange={(e) => setAdFollowers(Math.max(0, Number(e.target.value) || 0))} className={input} /></label>
        </div>
      )}
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("language")} className="rounded border border-slate-300 bg-white px-1 text-[13px]">
        <option value="zh-TW">繁體中文</option>
        <option value="en">English</option>
      </select>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={tc("text")} aria-label={tc("text")} rows={3} maxLength={560} className={input} />
      <textarea value={alt} onChange={(e) => setAlt(e.target.value)} placeholder={tc("translation")} aria-label={tc("translation")} rows={2} maxLength={560} className={input} />

      <div className="space-y-1">
        <p className="text-[13px] font-semibold">{t("attach", { count: picked.length, max: MAX_MEDIA_PER_POST })}</p>
        <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
          {assets.map((a) => (
            <button key={a.id} type="button" onClick={() => togglePick(a.id)} title={a.name} className={`rounded p-0.5 ${picked.includes(a.id) ? "ring-4 ring-red-500" : "ring-1 ring-slate-200"}`} aria-pressed={picked.includes(a.id)}>
              <Thumb a={a} size={64} />
            </button>
          ))}
        </div>
        <Uploader
          exerciseId={exerciseId}
          onUploaded={(a) => {
            setAssets((xs) => [a, ...xs]);
            togglePick(a.id);
          }}
        />
      </div>

      <label className="flex items-center gap-2 text-[13px] font-semibold">
        <input type="checkbox" checked={isDis} onChange={(e) => setIsDis(e.target.checked)} />
        {t("markDis")}
      </label>
      {isDis && (
        <div className="space-y-2 rounded border border-red-200 bg-white p-2 text-[13px]">
          <div className="grid grid-cols-3 gap-2">
            <label>{t("infoTypeQ")}<select value={infoType} onChange={(e) => setInfoType(e.target.value as typeof infoType)} className={input}>{INFO_TYPES.map((x) => <option key={x} value={x}>{t(`infoType.${x}` as "infoType.DIS")}</option>)}</select></label>
            <label>{t("techniqueQ")}<select value={technique} onChange={(e) => setTechnique(e.target.value as typeof technique)} className={input}>{TECHNIQUES.map((x) => <option key={x} value={x}>{t(`technique.${x}` as "technique.FABRICATED")}</option>)}</select></label>
            <label>{t("amplifyQ")}<select value={amplify} onChange={(e) => setAmp(e.target.value as typeof amplify)} className={input}>{AMPLIFY_LEVELS.map((x) => <option key={x} value={x}>{t(`amplify.${x}` as "amplify.NONE")}</option>)}</select></label>
          </div>
          <textarea value={truthEn} onChange={(e) => setTruthEn(e.target.value)} placeholder={t("truthEnPh")} aria-label={t("truthEnPh")} rows={2} className={input} />
          <textarea value={truthZh} onChange={(e) => setTruthZh(e.target.value)} placeholder={t("truthZhPh")} aria-label={t("truthZhPh")} rows={2} className={input} />
          <textarea value={narrative} onChange={(e) => setNarrative(e.target.value)} placeholder={t("narrativePh")} aria-label={t("narrativePh")} rows={2} className={input} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button disabled={!live || busy || (!text.trim() && !picked.length)} className="rounded bg-red-700 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">{t("inject")}</button>
        {claudeOn && <button type="button" disabled={busy} onClick={draft} className="rounded bg-violet-700 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">{t("draftClaude")}</button>}
        {claudeOn && <button type="button" disabled={busy || !text.trim()} onClick={translate} className="rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50">{tc("translate")}</button>}
      </div>
      {!live && <p className="text-[12px] text-slate-500">{t("notLive")}</p>}
      {msg && <p role="status" className="text-[13px] text-slate-700">{msg}</p>}
    </form>
  );
}

function TrackerCard({ it, refresh, live }: { it: DisItem; refresh: () => Promise<void>; live: boolean }) {
  const t = useTranslations("dis");
  const locale = useLocale();
  const zh = locale === "zh-TW";
  const [reason, setReason] = useState<(typeof LABEL_REASONS)[number]>("FALSE");
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    await fn();
    setBusy(false);
    await refresh();
  };
  const ttd = it.firstFlagMin !== null ? Math.max(0, Math.round(it.firstFlagMin - it.scenarioMin)) : null;
  const checks = Object.entries(it.checks);

  return (
    <li className={`rounded-lg border p-3 text-[13px] ${it.infoType ? "border-red-200 bg-white" : "border-slate-200 bg-slate-50"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate"><b>{zh ? it.authorNameZh : it.authorName}</b> <span className="text-slate-500">{it.handle} · {clockLabel(it.scenarioMin)}</span></p>
          <p className="line-clamp-2 text-slate-700">{it.content}{it.mediaCount > 0 && ` 📎${it.mediaCount}`}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1">
          {it.injectSerial && <span className="rounded bg-amber-100 px-1.5 font-mono text-[11px] text-amber-900">{it.injectSerial}</span>}
          {it.infoType ? (
            <span className="rounded bg-red-100 px-1.5 text-[11px] font-semibold text-red-800">{t(`infoTypeShort.${it.infoType}` as "infoTypeShort.DIS")} · {t(`technique.${it.technique}` as "technique.FABRICATED")}</span>
          ) : (
            <span className="rounded bg-emerald-100 px-1.5 text-[11px] font-semibold text-emerald-800">{t("notFalse")}</span>
          )}
          {it.label !== "NONE" && <span className="rounded bg-slate-800 px-1.5 text-[11px] text-white">{it.label === "REMOVED" ? t("removedShort") : t("labelledShort")}</span>}
        </div>
      </div>
      {(it.truthEn || it.truthZh) && <p className="mt-1 rounded bg-emerald-50 px-2 py-1 text-emerald-900"><b>{t("truth")}:</b> {zh ? it.truthZh || it.truthEn : it.truthEn || it.truthZh}</p>}

      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t("reach")} value={`👁 ${compactCount(it.reach.views)}`} sub={it.reach.perHour > 0 ? t("perHour", { count: compactCount(it.reach.perHour * 38) }) : t("notSpreading")} />
        <Stat label={t("slowedBy")} value={`${Math.round((1 - it.reach.damping) * 100)}%`} sub={t("slowedHelp")} />
        <Stat label={t("timeToDetect")} value={ttd === null ? "—" : t("minutes", { count: ttd })} sub={it.firstFlagMin !== null ? clockLabel(it.firstFlagMin) : t("notFlagged")} />
        <Stat label={t("timeToCounter")} value={it.counters[0] ? t("minutes", { count: Math.max(0, Math.round(it.counters[0].scenarioMin - it.scenarioMin)) }) : "—"} sub={it.counters[0] ? it.counters[0].by : t("notCountered")} />
      </div>
      {checks.length > 0 && <p className="mt-2 text-slate-600">🔎 {checks.map(([k, n]) => `${t(`check.${k}` as "check.ACCOUNT")} ×${n}`).join(" · ")}</p>}

      {it.assessments.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {it.assessments.map((a) => (
            <li key={a.id}>
              {a.correct === true ? "✅" : a.correct === false ? "❌" : "❔"} <span className="font-mono text-slate-500">{clockLabel(a.scenarioMin)}</span> <b>{a.by}</b>: {t(`verdict.${a.verdict}` as "verdict.FALSE")}
              {a.infoType && ` · ${t(`infoTypeShort.${a.infoType}` as "infoTypeShort.DIS")}`}
              {a.technique && ` · ${t(`technique.${a.technique}` as "technique.FABRICATED")}`} · {t("confidenceShort", { level: t(`level.${a.confidence}` as "level.LOW") })} · {t("harmShort", { level: t(`level.${a.harm}` as "level.LOW") })}
              {a.actions.length > 0 && <span className="text-slate-500"> · {a.actions.map((x) => t(`action.${x}` as "action.MONITOR")).join(", ")}</span>}
              {a.rationale && <span className="block pl-6 text-slate-600">“{a.rationale}”</span>}
            </li>
          ))}
        </ul>
      )}
      {it.counters.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {it.counters.map((c) => (
            <li key={c.id} className="text-slate-700">✍️ <span className="font-mono text-slate-500">{clockLabel(c.scenarioMin)}</span> <b>{c.by}</b> ({c.kind === "QUOTE" ? t("quoteShort") : t("replyShort")}): {c.content}</li>
          ))}
        </ul>
      )}
      {it.notes.map((n) => (
        <div key={n.id} className="mt-2 rounded border border-sky-200 bg-sky-50/60 p-2">
          <p>👥 <b>{n.by}</b> · {clockLabel(n.scenarioMin)} · <StatusChip status={n.status} /> {n.decidedBy === "AUTO" && <span className="text-slate-500">({t("auto")})</span>}</p>
          <p className="whitespace-pre-wrap">{n.body}</p>
          {n.status === "PROPOSED" && (
            <div className="mt-1 flex gap-2">
              <button type="button" disabled={busy} onClick={() => act(() => decideNote(n.id, true))} className={small}>{t("approve")}</button>
              <button type="button" disabled={busy} onClick={() => act(() => decideNote(n.id, false))} className={small}>{t("reject")}</button>
            </div>
          )}
        </div>
      ))}
      {it.reports.map((r) => (
        <div key={r.id} className="mt-2 rounded border border-orange-200 bg-orange-50/60 p-2">
          <p>🚩 <b>{r.by}</b> · {clockLabel(r.scenarioMin)} · {t(`reason.${r.reason}` as "reason.FALSE")} · <StatusChip status={r.status} outcome={r.outcome} /> {r.decidedBy === "AUTO" && <span className="text-slate-500">({t("auto")})</span>}</p>
          {r.detail && <p className="text-slate-700">{r.detail}</p>}
          {r.status === "PENDING" && (
            <div className="mt-1 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => act(() => decideReport(r.id, "LABEL", reason))} className={small}>{t("doLabel")}</button>
              <button type="button" disabled={busy} onClick={() => act(() => decideReport(r.id, "REMOVE", reason))} className={small}>{t("doRemove")}</button>
              <button type="button" disabled={busy} onClick={() => act(() => decideReport(r.id, "DECLINE"))} className={small}>{t("decline")}</button>
            </div>
          )}
        </div>
      ))}

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
        {it.infoType && (
          <label className="flex items-center gap-1 text-[12px]">
            {t("amplifyQ")}
            <select value={it.amplify} disabled={busy} onChange={(e) => act(() => setAmplify(it.postId, e.target.value))} className="rounded border border-slate-300 bg-white px-1">
              {AMPLIFY_LEVELS.map((x) => <option key={x} value={x}>{t(`amplify.${x}` as "amplify.NONE")}</option>)}
            </select>
          </label>
        )}
        <button type="button" disabled={busy || !live} onClick={() => act(() => botAmplify(it.postId, 10))} className={small}>{t("botAmplify")}</button>
        <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} aria-label={t("labelReason")} className="rounded border border-slate-300 bg-white px-1 text-[12px]">
          {LABEL_REASONS.map((x) => <option key={x} value={x}>{t(`labelTitle.${x}` as "labelTitle.FALSE")}</option>)}
        </select>
        {it.label !== "LABELLED" && <button type="button" disabled={busy} onClick={() => act(() => setPostLabel(it.postId, "LABELLED", reason))} className={small}>{t("doLabel")}</button>}
        {it.label !== "REMOVED" && <button type="button" disabled={busy} onClick={() => act(() => setPostLabel(it.postId, "REMOVED", reason))} className={small}>{t("doRemove")}</button>}
        {it.label !== "NONE" && <button type="button" disabled={busy} onClick={() => act(() => setPostLabel(it.postId, "NONE"))} className={small}>{t("restore")}</button>}
      </div>
    </li>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded bg-slate-50 px-2 py-1">
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-bold">{value}</p>
      <p className="truncate text-[11px] text-slate-500">{sub}</p>
    </div>
  );
}

/** White cell tab: inject disinformation with photos and video, run the platform, and watch the team respond. */
export function ConsoleDisinfo({ state, dis, refreshDis, refreshFeed, personas, claudeOn }: { state: ExerciseState; dis: DisinfoState | null; refreshDis: () => Promise<void>; refreshFeed: () => Promise<void>; personas: ConsolePersona[]; claudeOn: boolean }) {
  const t = useTranslations("dis");
  const exerciseId = state.exercise.id;
  const live = state.exercise.status === "RUNNING" || state.exercise.status === "PAUSED";
  const [assets, setAssets] = useState<MediaAssetView[]>([]);
  const [filter, setFilter] = useState<"all" | "false" | "pending">("all");
  useEffect(() => {
    void listMediaAction(exerciseId).then((r) => r.ok && setAssets(r.data));
  }, [exerciseId]);
  const refreshAll = async () => {
    await Promise.all([refreshDis(), refreshFeed()]);
  };
  const items = (dis?.items ?? []).filter((i) =>
    filter === "false" ? i.infoType : filter === "pending" ? i.notes.some((n) => n.status === "PROPOSED") || i.reports.some((r) => r.status === "PENDING") : true,
  );
  const falseItems = dis?.items.filter((i) => i.infoType) ?? [];
  const detected = falseItems.filter((i) => i.firstFlagMin !== null).length;

  return (
    <div className="grid gap-4 p-3 2xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <Composer exerciseId={exerciseId} personas={personas} claudeOn={claudeOn} live={live} assets={assets} setAssets={setAssets} onPosted={() => void refreshAll()} />
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">{t("trackerTitle")}</h2>
            <label className="flex items-center gap-2 text-[13px]">
              {t("platformMode")}
              <select value={dis?.platformMode ?? "AUTO"} onChange={async (e) => { await setPlatformMode(exerciseId, e.target.value as "AUTO" | "MANUAL"); await refreshDis(); }} className="rounded border border-slate-300 bg-white px-1">
                <option value="AUTO">{t("modeAuto")}</option>
                <option value="MANUAL">{t("modeManual")}</option>
              </select>
            </label>
          </div>
          <p className="text-[12px] text-slate-500">{dis?.platformMode === "MANUAL" ? t("modeManualHelp") : t("modeAutoHelp")}</p>
          <p className="mt-1 text-[13px]">{t("summary", { total: falseItems.length, detected, reports: dis?.pending.reports ?? 0, notes: dis?.pending.notes ?? 0 })}</p>
          <div className="mt-2 flex gap-1 text-[12px]">
            {(["all", "false", "pending"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-0.5 ${filter === f ? "bg-slate-900 text-white" : "border border-slate-300"}`}>{t(`filter.${f}`)}</button>
            ))}
          </div>
          {items.length === 0 ? <p className="py-6 text-center text-[13px] text-slate-500">{t("trackerEmpty")}</p> : <ul className="mt-3 space-y-3">{items.map((it) => <TrackerCard key={it.postId} it={it} refresh={refreshAll} live={live} />)}</ul>}
        </div>
      </div>
      <MediaLibrary exerciseId={exerciseId} assets={assets} setAssets={setAssets} />
    </div>
  );
}
