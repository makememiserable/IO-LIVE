"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { MediaState, PressSessionView } from "@/lib/media";
import { controllerEndPress, openPress, queuePressQuestion } from "@/app/actions/media";
import { Transcript } from "../media/PressRoom";
import { pName } from "../media/EmailParts";

const input = "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm";
type Lang = "en" | "zh-TW";

function SessionCard({ s, refresh }: { s: PressSessionView; refresh: () => Promise<void> }) {
  const t = useTranslations("console");
  const tp = useTranslations("press");
  const locale = useLocale();
  const [personaId, setPersonaId] = useState(s.attendees[0]?.id ?? "");
  const [lang, setLang] = useState<Lang>((s.attendees[0]?.primaryLang as Lang) ?? "en");
  const [text, setText] = useState("");
  const [alt, setAlt] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">{locale === "zh-TW" ? s.titleZh : s.titleEn}</h3>
        <span className={`rounded px-2 text-[12px] font-semibold ${s.status === "LIVE" ? "bg-red-600 text-white" : s.status === "OPEN" ? "bg-amber-100" : "bg-slate-200"}`}>
          {s.status === "LIVE" ? tp("live") : s.status === "CLOSED" ? tp("closed") : "OPEN"}
        </span>
      </div>
      <p className="text-[12px] text-slate-500">{t("attendees")}: {s.attendees.map((p) => pName(p, locale)).join(", ")} · {tp("asked", { count: s.questionsAsked, max: s.maxQuestions })}</p>
      <Transcript session={s} compact />
      {s.status !== "CLOSED" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await queuePressQuestion(s.id, personaId, text, lang, alt);
            setMsg(r.ok ? t("queued") : r.error);
            if (r.ok) {
              setText("");
              setAlt("");
            }
            await refresh();
          }}
          className="space-y-1 border-t border-slate-100 pt-2"
        >
          <p className="text-sm font-semibold">{t("queueQ")}</p>
          <div className="flex gap-2">
            <select value={personaId} onChange={(e) => setPersonaId(e.target.value)} className={input}>
              {s.attendees.map((p) => <option key={p.id} value={p.id}>{pName(p, locale)}</option>)}
            </select>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded border border-slate-300 bg-white px-1 text-[13px]">
              <option value="en">EN</option>
              <option value="zh-TW">中文</option>
            </select>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={t("text")} className={input} />
          <textarea value={alt} onChange={(e) => setAlt(e.target.value)} rows={2} placeholder={t("translation")} className={input} />
          <div className="flex gap-2">
            <button disabled={!text.trim()} className="rounded bg-slate-900 px-3 py-1 text-[13px] text-white disabled:opacity-50">{t("queueBtn")}</button>
            <button type="button" onClick={async () => { if (confirm(tp("confirmEnd"))) { await controllerEndPress(s.id); await refresh(); } }} className="rounded border border-red-300 px-3 py-1 text-[13px] text-red-700">
              {t("endPress")}
            </button>
          </div>
          {msg && <p className="text-[12px] text-slate-600">{msg}</p>}
        </form>
      )}
    </div>
  );
}

export function ConsolePress({ media, refresh }: { media: MediaState; refresh: () => Promise<void> }) {
  const t = useTranslations("console");
  const locale = useLocale();
  const [picked, setPicked] = useState<string[]>([]);
  const [titleEn, setTitleEn] = useState("");
  const [titleZh, setTitleZh] = useState("");
  const [briefEn, setBriefEn] = useState("");
  const [briefZh, setBriefZh] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-3 p-3">
      {media.press.length === 0 && <p className="text-sm text-slate-500">{t("noPress")}</p>}
      {media.press.map((s) => <SessionCard key={s.id} s={s} refresh={refresh} />)}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await openPress(media.exercise.id, picked, titleEn, titleZh, briefEn, briefZh);
          setMsg(r.ok ? null : r.error);
          if (r.ok) {
            setPicked([]);
            setTitleEn("");
            setTitleZh("");
            setBriefEn("");
            setBriefZh("");
          }
          await refresh();
        }}
        className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
      >
        <h3 className="font-semibold">{t("openPress")}</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {media.journalists.map((p) => (
            <label key={p.id} className="flex items-center gap-1">
              <input type="checkbox" checked={picked.includes(p.key)} onChange={(e) => setPicked((x) => (e.target.checked ? [...x, p.key] : x.filter((k) => k !== p.key)))} />
              {pName(p, locale)}
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder={t("titleEn")} className={input} />
          <input value={titleZh} onChange={(e) => setTitleZh(e.target.value)} placeholder={t("titleZh")} className={input} />
        </div>
        <textarea value={briefEn} onChange={(e) => setBriefEn(e.target.value)} rows={2} placeholder={t("briefEn")} className={input} />
        <textarea value={briefZh} onChange={(e) => setBriefZh(e.target.value)} rows={2} placeholder={t("briefZh")} className={input} />
        <button disabled={!picked.length} className="rounded bg-red-600 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">{t("openPress")}</button>
        {msg && <p className="text-[12px] text-red-700">{msg}</p>}
      </form>
    </div>
  );
}
