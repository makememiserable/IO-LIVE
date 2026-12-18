"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { FeedPost } from "@/lib/feed";
import { INFO_TYPES, LEVELS, REPORT_REASONS, RESPONSE_ACTIONS, TECHNIQUES, VERDICTS } from "@/lib/constants";
import { postTeamView, proposeNote, reportPost, runCheck, submitAssessment, type AccountCheck, type PostTeamView } from "@/app/actions/disinfo";
import { AuthorLine, Avatar } from "./PostCard";
import { clockLabel, compactCount } from "./format";

type MediaKind = "REVERSE" | "METADATA" | "FORENSIC";
const box = "rounded-xl border border-slate-200 p-3";
const input = "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm";
const btn = "rounded-full border border-slate-300 px-3 py-1 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-50";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Trainee side panel for one post: verify it (account and media checks), record an
 * assessment, and respond (counter-post, context note, platform report). Everything is
 * shared with the team, so trainees can split the work without the white cell.
 */
export function AssessPanel({ post, onClose, onCounter, refresh }: { post: FeedPost; onClose: () => void; onCounter: (p: FeedPost, kind: "reply" | "quote") => void; refresh: () => Promise<void> }) {
  const t = useTranslations("dis");
  const locale = useLocale();
  const zh = locale === "zh-TW";
  const [team, setTeam] = useState<PostTeamView | null>(null);
  const [account, setAccount] = useState<AccountCheck | null>(null);
  const [results, setResults] = useState<Record<string, { found: boolean; en: string; zh: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const [verdict, setVerdict] = useState<(typeof VERDICTS)[number]>("UNVERIFIED");
  const [infoType, setInfoType] = useState<"" | (typeof INFO_TYPES)[number]>("");
  const [technique, setTechnique] = useState<"" | (typeof TECHNIQUES)[number]>("");
  const [confidence, setConfidence] = useState<(typeof LEVELS)[number]>("MEDIUM");
  const [harm, setHarm] = useState<(typeof LEVELS)[number]>("MEDIUM");
  const [actions, setActions] = useState<(typeof RESPONSE_ACTIONS)[number][]>([]);
  const [rationale, setRationale] = useState("");

  const [noteLang, setNoteLang] = useState<"en" | "zh-TW">(zh ? "zh-TW" : "en");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number]>("FALSE");
  const [detail, setDetail] = useState("");

  const loadTeam = useCallback(async () => {
    const r = await postTeamView(post.id);
    if (r.ok) setTeam(r.data);
  }, [post.id]);
  useEffect(() => {
    const first = setTimeout(() => void loadTeam(), 0);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(first);
      window.removeEventListener("keydown", onKey);
    };
  }, [loadTeam, onClose]);

  const err = (e: string) => setMsg({ text: t.has(`errors.${e}`) ? t(`errors.${e}` as "errors.invalid") : t("errors.invalid"), ok: false });
  const done = async (text: string) => {
    setMsg({ text, ok: true });
    await Promise.all([loadTeam(), refresh()]);
  };

  async function checkAccount() {
    setBusy("ACCOUNT");
    const r = await runCheck({ postId: post.id, kind: "ACCOUNT" });
    setBusy(null);
    if (r.ok && r.data.kind === "ACCOUNT") setAccount(r.data.account);
    else if (!r.ok) err(r.error);
    void loadTeam();
  }
  async function checkMedia(assetId: string, kind: MediaKind) {
    setBusy(assetId + kind);
    const r = await runCheck({ postId: post.id, kind, assetId });
    setBusy(null);
    if (r.ok && r.data.kind !== "ACCOUNT") {
      const { found, en, zh: z } = r.data;
      setResults((x) => ({ ...x, [assetId + kind]: { found, en, zh: z } }));
    } else if (!r.ok) err(r.error);
    void loadTeam();
  }
  async function assess(e: React.FormEvent) {
    e.preventDefault();
    setBusy("assess");
    const r = await submitAssessment({ postId: post.id, verdict, infoType: verdict === "ACCURATE" && infoType !== "MAL" ? "" : infoType, technique: verdict === "ACCURATE" ? "" : technique, confidence, harm, actions, rationale });
    setBusy(null);
    if (r.ok) {
      setRationale("");
      await done(t("assessed"));
    } else err(r.error);
  }
  async function sendNote(e: React.FormEvent) {
    e.preventDefault();
    setBusy("note");
    const r = await proposeNote({ postId: post.id, lang: noteLang, body: note });
    setBusy(null);
    if (r.ok) {
      setNote("");
      await done(t("noteSent"));
    } else err(r.error);
  }
  async function sendReport(e: React.FormEvent) {
    e.preventDefault();
    setBusy("report");
    const r = await reportPost({ postId: post.id, reason, detail });
    setBusy(null);
    if (r.ok) {
      setDetail("");
      await done(t("reportSent"));
    } else err(r.error);
  }

  const newAmplifiers = account?.amplifiers.filter((a) => a.joined && a.joined >= "2026-11" && a.followers < 100).length ?? 0;
  const mediaLabel = (kind: MediaKind) => t(`check.${kind}` as "check.REVERSE");

  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside role="dialog" aria-modal aria-label={t("panelTitle")} onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-[520px] overflow-y-auto bg-white shadow-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <h2 className="text-lg font-extrabold">🛡️ {t("panelTitle")}</h2>
          <button type="button" onClick={onClose} className={btn}>{t("close")}</button>
        </header>
        <div className="space-y-5 p-4">
          <div className={`${box} bg-slate-50`}>
            <div className="flex gap-2">
              <Avatar author={post.author} size={32} />
              <div className="min-w-0">
                <AuthorLine author={post.author} min={post.scenarioMin} />
                <p className="line-clamp-4 whitespace-pre-wrap text-[14px]">{post.content}</p>
                <p className="mt-1 text-[12px] text-slate-500">{t("stats", { views: compactCount(post.views), reposts: compactCount(post.reposts), media: post.media.length })}</p>
              </div>
            </div>
          </div>
          {msg && <p role="status" className={`rounded px-3 py-2 text-[13px] ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}

          <Section title={t("teamSoFar")}>
            {!team ? (
              <p className="text-[13px] text-slate-500">…</p>
            ) : team.assessments.length + team.notes.length + team.reports.length + team.checks.length === 0 ? (
              <p className="text-[13px] text-slate-500">{t("teamNothing")}</p>
            ) : (
              <ul className="space-y-1 text-[13px]">
                {team.assessments.map((a, i) => (
                  <li key={`a${i}`}>
                    <span className="font-mono text-slate-500">{clockLabel(a.scenarioMin)}</span> <b>{a.by}</b>: {t(`verdict.${a.verdict}` as "verdict.FALSE")}
                    {a.infoType && ` · ${t(`infoType.${a.infoType}` as "infoType.DIS")}`}
                    {a.technique && ` · ${t(`technique.${a.technique}` as "technique.FABRICATED")}`} · {t("confidenceShort", { level: t(`level.${a.confidence}` as "level.LOW") })}
                    {a.rationale && <span className="block pl-14 text-slate-600">“{a.rationale}”</span>}
                  </li>
                ))}
                {team.notes.map((n, i) => (
                  <li key={`n${i}`}>
                    <span className="font-mono text-slate-500">{clockLabel(n.scenarioMin)}</span> <b>{n.by}</b>: {t("noteBy")} · <StatusChip status={n.status} />
                  </li>
                ))}
                {team.reports.map((r, i) => (
                  <li key={`r${i}`}>
                    <span className="font-mono text-slate-500">{clockLabel(r.scenarioMin)}</span> <b>{r.by}</b>: {t("reportBy", { reason: t(`reason.${r.reason}` as "reason.FALSE") })} · <StatusChip status={r.status} outcome={r.outcome} />
                  </li>
                ))}
                {team.checks.length > 0 && (
                  <li className="text-slate-500">{t("checksRun", { count: team.checks.length, people: [...new Set(team.checks.map((c) => c.by))].join(", ") })}</li>
                )}
              </ul>
            )}
          </Section>

          <Section title={t("verify")}>
            {post.author.type !== "team" && (
              <div className={box}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold">👤 {t("check.ACCOUNT")}</p>
                  <button type="button" disabled={busy === "ACCOUNT"} onClick={checkAccount} className={btn}>{account ? t("runAgain") : t("run")}</button>
                </div>
                {account && (
                  <div className="mt-2 space-y-1 text-[13px]">
                    <p>
                      <b>{zh ? account.nameZh : account.name}</b> {account.handle} {account.verified ? `· ✔ ${t("verified")}` : `· ${t("notVerified")}`}
                    </p>
                    <p className="text-slate-600">{zh ? account.bioZh || account.bioEn : account.bioEn || account.bioZh || t("noBio")}</p>
                    <p>{t("accountFacts", { joined: account.joined ?? t("unknown"), followers: compactCount(account.followers), posts: account.postsInExercise })}</p>
                    {account.lookalikes.length > 0 && (
                      <p className="rounded bg-amber-50 px-2 py-1 text-amber-900">⚠ {t("lookalikes", { list: account.lookalikes.map((l) => `${l.handle}${l.verified ? " ✔" : ""}`).join(", ") })}</p>
                    )}
                    {account.amplifiers.length > 0 && (
                      <div className="rounded bg-slate-50 px-2 py-1">
                        <p>{t("amplifiers", { count: account.amplifiers.length, fresh: newAmplifiers })}</p>
                        <ul className="mt-1 max-h-28 overflow-y-auto font-mono text-[12px] text-slate-600">
                          {account.amplifiers.slice(0, 25).map((a) => (
                            <li key={a.handle}>{a.handle} · {a.joined ?? "?"} · {t("followersShort", { count: a.followers })}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {post.media.map((m, i) => (
              <div key={m.id} className={box}>
                <p className="text-[14px] font-semibold">{m.kind === "VIDEO" ? "🎞️" : "🖼️"} {t(m.kind === "VIDEO" ? "videoN" : "photoN", { n: i + 1 })}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["REVERSE", "METADATA", "FORENSIC"] as const).map((k) => (
                    <button key={k} type="button" disabled={busy === m.id + k} onClick={() => checkMedia(m.id, k)} className={btn}>{mediaLabel(k)}</button>
                  ))}
                </div>
                {(["REVERSE", "METADATA", "FORENSIC"] as const).map((k) => {
                  const r = results[m.id + k];
                  if (!r) return null;
                  const text = r.found ? (zh ? r.zh || r.en : r.en || r.zh) : t(`nothing.${k}` as "nothing.REVERSE");
                  return (
                    <p key={k} className={`mt-2 rounded px-2 py-1 text-[13px] ${r.found ? "bg-sky-50 text-sky-950" : "bg-slate-50 text-slate-600"}`}>
                      <b>{mediaLabel(k)}:</b> {text}
                    </p>
                  );
                })}
              </div>
            ))}
            <details className={`${box} text-[13px]`}>
              <summary className="cursor-pointer font-semibold">🔎 {t("lookFor")}</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
                {(["identical", "newAccounts", "simplified", "signage", "noticeNumber", "jump", "emotion", "source"] as const).map((k) => (
                  <li key={k}>{t(`indicators.${k}`)}</li>
                ))}
              </ul>
            </details>
          </Section>

          <Section title={t("assessTitle")}>
            <form onSubmit={assess} className={`${box} space-y-2 text-[13px]`}>
              <fieldset className="flex flex-wrap gap-2">
                <legend className="mb-1 font-semibold">{t("verdictQ")}</legend>
                {VERDICTS.map((v) => (
                  <label key={v} className={`cursor-pointer rounded-full border px-3 py-1 ${verdict === v ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300"}`}>
                    <input type="radio" name="verdict" value={v} checked={verdict === v} onChange={() => setVerdict(v)} className="sr-only" />
                    {t(`verdict.${v}` as "verdict.FALSE")}
                  </label>
                ))}
              </fieldset>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  {t("infoTypeQ")}
                  <select value={infoType} onChange={(e) => setInfoType(e.target.value as typeof infoType)} className={input}>
                    <option value="">{t("notSure")}</option>
                    {INFO_TYPES.map((x) => (
                      <option key={x} value={x}>{t(`infoType.${x}` as "infoType.DIS")}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  {t("techniqueQ")}
                  <select value={technique} onChange={(e) => setTechnique(e.target.value as typeof technique)} disabled={verdict === "ACCURATE"} className={input}>
                    <option value="">{t("notSure")}</option>
                    {TECHNIQUES.map((x) => (
                      <option key={x} value={x}>{t(`technique.${x}` as "technique.FABRICATED")}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  {t("confidenceQ")}
                  <select value={confidence} onChange={(e) => setConfidence(e.target.value as typeof confidence)} className={input}>
                    {LEVELS.map((x) => <option key={x} value={x}>{t(`level.${x}` as "level.LOW")}</option>)}
                  </select>
                </label>
                <label className="block">
                  {t("harmQ")}
                  <select value={harm} onChange={(e) => setHarm(e.target.value as typeof harm)} className={input}>
                    {LEVELS.map((x) => <option key={x} value={x}>{t(`level.${x}` as "level.LOW")}</option>)}
                  </select>
                </label>
              </div>
              <fieldset>
                <legend className="mb-1 font-semibold">{t("actionsQ")}</legend>
                <div className="grid grid-cols-2 gap-1">
                  {RESPONSE_ACTIONS.map((a) => (
                    <label key={a} className="flex items-center gap-1.5">
                      <input type="checkbox" checked={actions.includes(a)} onChange={(e) => setActions((xs) => (e.target.checked ? [...xs, a] : xs.filter((x) => x !== a)))} />
                      {t(`action.${a}` as "action.MONITOR")}
                    </label>
                  ))}
                </div>
              </fieldset>
              <textarea value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder={t("rationalePh")} aria-label={t("rationale")} rows={3} maxLength={2000} className={input} />
              <button disabled={busy === "assess"} className="rounded-full bg-slate-900 px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50">{t("saveAssessment")}</button>
            </form>
          </Section>

          <Section title={t("respond")}>
            <div className={`${box} space-y-2 text-[13px]`}>
              <p className="font-semibold">✍️ {t("counterTitle")}</p>
              <p className="text-slate-600">{t("counterTip")}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => onCounter(post, "quote")} className={btn}>{t("counterQuote")}</button>
                <button type="button" onClick={() => onCounter(post, "reply")} className={btn}>{t("counterReply")}</button>
              </div>
            </div>
            {post.author.type !== "team" && (
              <>
                <form onSubmit={sendNote} className={`${box} space-y-2 text-[13px]`}>
                  <p className="font-semibold">👥 {t("noteFormTitle")}</p>
                  <p className="text-slate-600">{t("noteTip")}</p>
                  <select value={noteLang} onChange={(e) => setNoteLang(e.target.value as "en" | "zh-TW")} aria-label={t("noteLang")} className="rounded border border-slate-300 bg-white px-1">
                    <option value="zh-TW">繁體中文</option>
                    <option value="en">English</option>
                  </select>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePh")} aria-label={t("noteFormTitle")} rows={3} maxLength={600} className={input} />
                  <button disabled={busy === "note" || note.trim().length < 10} className={btn}>{t("sendNote")}</button>
                </form>
                <form onSubmit={sendReport} className={`${box} space-y-2 text-[13px]`}>
                  <p className="font-semibold">🚩 {t("reportTitle")}</p>
                  <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} aria-label={t("reportReason")} className={input}>
                    {REPORT_REASONS.map((r) => <option key={r} value={r}>{t(`reason.${r}` as "reason.FALSE")}</option>)}
                  </select>
                  <textarea value={detail} onChange={(e) => setDetail(e.target.value)} placeholder={t("reportPh")} aria-label={t("reportDetail")} rows={2} maxLength={1000} className={input} />
                  <button disabled={busy === "report"} className={btn}>{t("sendReport")}</button>
                </form>
              </>
            )}
          </Section>
        </div>
      </aside>
    </div>
  );
}

export function StatusChip({ status, outcome }: { status: string; outcome?: string }) {
  const t = useTranslations("dis");
  const style: Record<string, string> = {
    PENDING: "bg-amber-100 text-amber-900",
    PROPOSED: "bg-amber-100 text-amber-900",
    APPROVED: "bg-emerald-100 text-emerald-800",
    ACTIONED: "bg-emerald-100 text-emerald-800",
    REJECTED: "bg-slate-200 text-slate-700",
    DECLINED: "bg-slate-200 text-slate-700",
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${style[status] ?? "bg-slate-100"}`}>
      {t(`status.${status}` as "status.PENDING")}
      {outcome ? ` · ${t(`outcome.${outcome}` as "outcome.LABELLED")}` : ""}
    </span>
  );
}
