"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ExerciseState, FeedPost } from "@/lib/feed";
import type { DraftPost } from "@/lib/claude";
import { draftWithClaude, postAsPersona, releaseSitrep, translateText } from "@/app/actions/control";
import type { ConsolePersona } from "./types";

const AD_HOC = "__adhoc__";
type Lang = "en" | "zh-TW";
const input = "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm";

export function LiveInjectPanel({
  state,
  personas,
  replyTo,
  clearReply,
  claudeOn,
  refresh,
}: {
  state: ExerciseState;
  personas: ConsolePersona[];
  replyTo: FeedPost | null;
  clearReply: () => void;
  claudeOn: boolean;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("console");
  const locale = useLocale();
  const exerciseId = state.exercise.id;
  const live = state.exercise.status === "RUNNING" || state.exercise.status === "PAUSED";

  const [personaId, setPersonaId] = useState(personas[0]?.id ?? AD_HOC);
  const [adName, setAdName] = useState("");
  const [adHandle, setAdHandle] = useState("@");
  const persona = personas.find((p) => p.id === personaId);
  const [lang, setLang] = useState<Lang>((persona?.primaryLang as Lang) ?? "zh-TW");
  const [text, setText] = useState("");
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [instruction, setInstruction] = useState("");
  const [count, setCount] = useState(1);
  const [adKind, setAdKind] = useState("");
  const [drafts, setDrafts] = useState<DraftPost[]>([]);
  const [drafting, setDrafting] = useState(false);

  const [sitEn, setSitEn] = useState("");
  const [sitZh, setSitZh] = useState("");

  function choosePersona(id: string) {
    setPersonaId(id);
    const p = personas.find((x) => x.id === id);
    if (p) setLang(p.primaryLang as Lang);
  }

  async function publish(d: { text: string; lang: Lang; alt?: string; authorName?: string; authorHandle?: string }) {
    const useAdHoc = Boolean(d.authorName && d.authorHandle) || personaId === AD_HOC;
    return postAsPersona({
      exerciseId,
      personaId: useAdHoc ? undefined : personaId,
      authorName: useAdHoc ? d.authorName || adName : undefined,
      authorHandle: useAdHoc ? d.authorHandle || adHandle : undefined,
      lang: d.lang,
      content: d.text,
      contentAlt: d.alt || undefined,
      parentId: replyTo?.id,
    });
  }

  async function postManual(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await publish({ text, lang, alt });
    setBusy(false);
    if (r.ok) {
      setText("");
      setAlt("");
      setMsg(t("posted"));
      clearReply();
      await refresh();
    } else setMsg(r.error);
  }

  async function doTranslate() {
    setBusy(true);
    const r = await translateText(text, lang === "zh-TW" ? "en" : "zh-TW");
    setBusy(false);
    if (r.ok) setAlt(r.data);
    else setMsg(r.error);
  }

  async function draft() {
    setDrafting(true);
    setMsg(null);
    const r = await draftWithClaude({
      exerciseId,
      personaId: personaId === AD_HOC ? undefined : personaId,
      adHocKind: personaId === AD_HOC ? adKind : undefined,
      instruction,
      count,
      replyToPostId: replyTo?.id,
    });
    setDrafting(false);
    if (r.ok) setDrafts(r.data);
    else setMsg(r.error);
  }

  async function postDraft(i: number) {
    const d = drafts[i];
    const r = await publish({ text: d.text, lang: d.lang, alt: d.translation, authorName: d.authorName || undefined, authorHandle: d.authorHandle || undefined });
    if (r.ok) setDrafts((ds) => ds.filter((_, j) => j !== i));
    else setMsg(r.error);
    await refresh();
  }

  async function postAll() {
    setBusy(true);
    for (const d of drafts) {
      await publish({ text: d.text, lang: d.lang, alt: d.translation, authorName: d.authorName || undefined, authorHandle: d.authorHandle || undefined });
    }
    setDrafts([]);
    setBusy(false);
    clearReply();
    await refresh();
  }

  async function sitrep(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await releaseSitrep(exerciseId, sitEn, sitZh);
    setBusy(false);
    if (r.ok) {
      setSitEn("");
      setSitZh("");
      await refresh();
    } else setMsg(r.error);
  }

  const name = (p: ConsolePersona) => (locale === "zh-TW" ? p.nameZh : p.nameEn);
  return (
    <div className="space-y-4">
      <form onSubmit={postManual} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
        <h2 className="font-bold">{t("compose")}</h2>
        <label className="block text-[13px]">
          {t("asPersona")}
          <select value={personaId} onChange={(e) => choosePersona(e.target.value)} className={input}>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>{name(p)} {p.handle}</option>
            ))}
            <option value={AD_HOC}>{t("adHoc")}</option>
          </select>
        </label>
        {personaId === AD_HOC && (
          <div className="grid grid-cols-2 gap-2">
            <input value={adName} onChange={(e) => setAdName(e.target.value)} placeholder={t("adHocName")} className={input} />
            <input value={adHandle} onChange={(e) => setAdHandle(e.target.value)} placeholder={t("adHocHandle")} className={input} />
          </div>
        )}
        {replyTo && (
          <div className="flex items-start justify-between gap-2 rounded bg-slate-50 p-2 text-[12px]">
            <span className="line-clamp-2"><b>{t("replyTo")} {replyTo.author.handle}:</b> {replyTo.content}</span>
            <button type="button" onClick={clearReply} className="shrink-0 text-sky-700 hover:underline">{t("clearReply")}</button>
          </div>
        )}
        <div className="flex gap-2 text-[13px]">
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded border border-slate-300 bg-white px-1">
            <option value="zh-TW">繁體中文</option>
            <option value="en">English</option>
          </select>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t("text")} rows={3} maxLength={560} className={input} />
        <textarea value={alt} onChange={(e) => setAlt(e.target.value)} placeholder={t("translation")} rows={2} maxLength={560} className={input} />
        <div className="flex flex-wrap gap-2">
          <button disabled={!live || busy || !text.trim()} className="rounded bg-slate-900 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">{t("postIt")}</button>
          {claudeOn && <button type="button" disabled={busy || !text.trim()} onClick={doTranslate} className="rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50">{t("translate")}</button>}
        </div>
      </form>

      <div className="space-y-2 rounded-lg border border-violet-200 bg-violet-50/50 p-3">
        <h2 className="font-bold">{t("claude")}</h2>
        {!claudeOn ? (
          <p className="text-[13px] text-slate-600">{t("claudeOff")}</p>
        ) : (
          <>
            <p className="text-[12px] text-slate-500">{t("asPersona")}: {persona ? `${name(persona)} ${persona.handle}` : t("adHoc")}{replyTo ? ` · ${t("replyTo")} ${replyTo.author.handle}` : ""}</p>
            {personaId === AD_HOC && <input value={adKind} onChange={(e) => setAdKind(e.target.value)} placeholder={t("adHocKindPh")} aria-label={t("adHocKind")} className={input} />}
            <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder={t("instructionPh")} aria-label={t("instruction")} rows={2} className={input} />
            <label className="flex items-center gap-2 text-[13px]">
              {t("count")}
              <input type="number" min={1} max={30} value={count} onChange={(e) => setCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} className="w-16 rounded border border-slate-300 px-1" />
            </label>
            <p className="text-[11px] text-slate-500">{t("countHint")}</p>
            <button type="button" disabled={drafting} onClick={draft} className="rounded bg-violet-700 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">
              {drafting ? t("drafting") : t("draft")}
            </button>
            {drafts.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">{t("drafts")}</h3>
                  <button type="button" disabled={!live || busy} onClick={postAll} className="rounded bg-slate-900 px-2 py-0.5 text-[12px] text-white disabled:opacity-50">{t("postAll")}</button>
                </div>
                {drafts.map((d, i) => (
                  <div key={i} className="rounded border border-slate-200 bg-white p-2 text-[13px]">
                    {d.authorHandle && <p className="font-semibold">{d.authorName} <span className="font-normal text-slate-500">{d.authorHandle}</span></p>}
                    <textarea value={d.text} onChange={(e) => setDrafts((ds) => ds.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} rows={3} className={input} />
                    <p className="mt-1 text-[12px] text-slate-500">{d.translation}</p>
                    <div className="mt-1 flex gap-2">
                      <button type="button" disabled={!live} onClick={() => postDraft(i)} className="rounded bg-slate-900 px-2 py-0.5 text-[12px] text-white disabled:opacity-50">{t("postDraft")}</button>
                      <button type="button" onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))} className="rounded border border-slate-300 px-2 py-0.5 text-[12px]">{t("discard")}</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <form onSubmit={sitrep} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
        <h2 className="font-bold">{t("sitrep")}</h2>
        <textarea value={sitEn} onChange={(e) => setSitEn(e.target.value)} placeholder={t("sitrepEn")} rows={2} className={input} />
        <textarea value={sitZh} onChange={(e) => setSitZh(e.target.value)} placeholder={t("sitrepZh")} rows={2} className={input} />
        <button disabled={!live || busy || (!sitEn.trim() && !sitZh.trim())} className="rounded bg-slate-900 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">{t("releaseSitrep")}</button>
      </form>
      {msg && <p className="text-[13px] text-slate-700" role="status">{msg}</p>}
    </div>
  );
}
