"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { PressSessionView, PressTurnView } from "@/lib/media";
import { answerPress, finishPress, startPress } from "@/app/actions/media";
import { useTrainee } from "../trainee/TraineeShell";
import { clockLabel } from "../feed/format";
import { JournalistAvatar } from "./JournalistAvatar";
import { pName } from "./EmailParts";
import { useDictation, useSpeaker } from "./useSpeech";

type Lang = "en" | "zh-TW";

export function Transcript({ session, compact = false }: { session: PressSessionView; compact?: boolean }) {
  const t = useTranslations("press");
  const locale = useLocale();
  const [alt, setAlt] = useState<Record<string, boolean>>({});
  const speaker = (turn: PressTurnView) =>
    turn.role === "JOURNALIST" ? (turn.persona ? `${pName(turn.persona, locale)}` : "Reporter") : turn.role === "MODERATOR" ? t("moderator") : `${t("spokesperson")}${turn.writtenBy ? ` (${turn.writtenBy})` : ""}`;
  return (
    <ol className={`space-y-2 ${compact ? "text-[13px]" : "text-[14px]"}`}>
      {session.turns.map((turn) => (
        <li key={turn.id} className={`rounded-lg p-2 ${turn.status === "QUEUED" ? "border border-dashed border-amber-400 bg-amber-50" : turn.role === "SPOKESPERSON" ? "bg-sky-50" : turn.role === "MODERATOR" ? "bg-slate-50 italic" : "bg-white"}`}>
          <p className="text-[12px] text-slate-500">
            <span className="font-mono">{clockLabel(turn.scenarioMin)}</span> · <b className="text-slate-700">{speaker(turn)}</b>
            {turn.role === "JOURNALIST" && <span> · {t(`sources.${turn.source as "AI"}`)}</span>}
            {turn.status === "QUEUED" && <span className="ml-1 font-semibold text-amber-800">QUEUED</span>}
          </p>
          <p className="whitespace-pre-wrap">{turn.text}</p>
          {turn.textAlt && (
            <button type="button" onClick={() => setAlt((a) => ({ ...a, [turn.id]: !a[turn.id] }))} className="text-[12px] text-sky-700 hover:underline">
              {t("showTranslation")}
            </button>
          )}
          {alt[turn.id] && <p className="mt-1 whitespace-pre-wrap border-l-2 border-slate-200 pl-2 text-slate-600">{turn.textAlt}</p>}
        </li>
      ))}
    </ol>
  );
}

function SelfCamera({ on }: { on: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: false })
      .then((s) => {
        stream = s;
        if (ref.current) ref.current.srcObject = s;
      })
      .catch(() => {});
    return () => stream?.getTracks().forEach((tr) => tr.stop());
  }, [on]);
  if (!on) return null;
  return <video ref={ref} autoPlay muted playsInline className="aspect-video w-full rounded-xl bg-black object-cover" />;
}

export function PressRoom() {
  const t = useTranslations("press");
  const locale = useLocale();
  const { media } = useTrainee();
  const sessions = media.state?.press ?? [];
  const current = sessions.find((s) => s.status !== "CLOSED") ?? null;
  const past = sessions.filter((s) => s.status === "CLOSED");
  const ex = media.state?.exercise;

  const [lang, setLang] = useState<Lang>(locale === "zh-TW" ? "zh-TW" : "en");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(true);
  const [camera, setCamera] = useState(false);
  const [showAlt, setShowAlt] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { speak, stop, speakingId } = useSpeaker();
  const appendText = useCallback((s: string) => setText((cur) => (cur ? `${cur} ${s.trim()}` : s.trim())), [setText]);
  const dict = useDictation(appendText);
  const spoken = useRef<Set<string>>(new Set());

  const lastQ = current ? [...current.turns].reverse().find((tr) => tr.role === "JOURNALIST" && tr.status === "DONE") : undefined;
  const lastTurn = current?.turns.filter((tr) => tr.status === "DONE").at(-1);
  const awaitingAnswer = current?.status === "LIVE" && lastTurn?.role === "JOURNALIST";

  // Speak each new journalist question once.
  useEffect(() => {
    if (!lastQ || spoken.current.has(lastQ.id)) return;
    spoken.current.add(lastQ.id);
    if (sound) speak(lastQ.id, lastQ.text, lastQ.lang, lastQ.persona?.key ?? "x", lastQ.persona?.voice);
  }, [lastQ, sound, speak]);

  async function begin() {
    if (!current) return;
    setBusy(true);
    setErr(null);
    if (lastQ) spoken.current.add(lastQ.id);
    const r = await startPress(current.id, text, lang);
    setBusy(false);
    if (r.ok) setText("");
    else setErr(r.error);
    await media.refresh();
  }

  async function answer(e: React.FormEvent) {
    e.preventDefault();
    if (!current || !text.trim()) return;
    dict.stop();
    stop();
    setBusy(true);
    setErr(null);
    const r = await answerPress(current.id, text, lang);
    setBusy(false);
    if (r.ok) setText("");
    else setErr(r.error);
    setShowAlt(false);
    await media.refresh();
  }

  async function end() {
    if (!current || !confirm(t("confirmEnd"))) return;
    stop();
    await finishPress(current.id);
    await media.refresh();
  }

  if (!current) {
    return (
      <div className="p-4">
        <h1 className="mb-3 text-xl font-bold">{t("title")}</h1>
        <p className="text-slate-600">{t("none")}</p>
        {past.length > 0 && (
          <div className="mt-6 space-y-4">
            <h2 className="font-semibold">{t("previous")}</h2>
            {past.map((s) => (
              <details key={s.id} className="rounded-lg border border-slate-200 p-3">
                <summary className="cursor-pointer font-medium">{locale === "zh-TW" ? s.titleZh : s.titleEn}</summary>
                <div className="mt-2">
                  <Transcript session={s} compact />
                </div>
              </details>
            ))}
          </div>
        )}
      </div>
    );
  }

  const live = current.status === "LIVE";
  const micButton = dict.supported ? (
    <button type="button" onClick={() => (dict.listening ? dict.stop() : dict.start(lang))} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${dict.listening ? "bg-red-600 text-white" : "border border-slate-300"}`}>
      {dict.listening ? `● ${t("micStop")}` : `🎙 ${t("mic")}`}
    </button>
  ) : (
    <span className="text-[12px] text-slate-500">{t("micUnsupported")}</span>
  );

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">
          {locale === "zh-TW" ? current.titleZh : current.titleEn}{" "}
          {live && <span className="ml-1 rounded bg-red-600 px-2 py-0.5 align-middle text-xs font-bold text-white">{t("live")}</span>}
        </h1>
        <div className="flex items-center gap-3 text-[13px]">
          <label className="flex items-center gap-1"><input type="checkbox" checked={sound} onChange={(e) => { setSound(e.target.checked); if (!e.target.checked) stop(); }} /> {t("sound")}</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} /> {t("camera")}</label>
          {live && <span className="text-slate-500">{t("asked", { count: current.questionsAsked, max: current.maxQuestions })}</span>}
        </div>
      </div>

      {/* The room: reporters' tiles, plus the spokesperson's own camera */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-900 p-2 sm:grid-cols-3 lg:grid-cols-4">
        {current.attendees.map((p) => (
          <JournalistAvatar key={p.id} persona={p} active={live && lastQ?.persona?.id === p.id} speaking={!!lastQ && speakingId === lastQ.id && lastQ.persona?.id === p.id} outlet={p.handle} />
        ))}
        {camera && (
          <div className="relative">
            <SelfCamera on={camera} />
            <span className="absolute bottom-1 left-2 text-[12px] font-semibold text-white">{t("spokesperson")}</span>
          </div>
        )}
      </div>

      {current.status === "OPEN" && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h2 className="font-semibold">{t("brief")}</h2>
          <p className="whitespace-pre-line text-[14px] text-slate-700">{locale === "zh-TW" ? current.briefZh : current.briefEn}</p>
          <p className="text-[13px] text-slate-500">{t("attending")}: {current.attendees.map((p) => pName(p, locale)).join(", ")}</p>
          <label className="block text-[13px] font-medium">{t("statement")}</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={t("statementPh")} className="w-full rounded border border-slate-300 p-2 text-[14px]" />
          {dict.interim && <p className="text-[13px] italic text-slate-500">{dict.interim}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded border border-slate-300 bg-white px-1 py-1 text-[13px]">
              <option value="en">English</option>
              <option value="zh-TW">繁體中文</option>
            </select>
            {micButton}
            <button disabled={busy || ex?.status === "ENDED"} onClick={begin} className="rounded-full bg-red-600 px-5 py-1.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">
              {busy ? t("starting") : t("podium")}
            </button>
          </div>
        </div>
      )}

      {live && (
        <>
          <div className="min-h-24 rounded-xl bg-black p-4 text-white">
            {awaitingAnswer && lastQ ? (
              <>
                <p className="text-[12px] uppercase tracking-wide text-amber-300">{lastQ.persona ? pName(lastQ.persona, locale) : ""}</p>
                <p className="mt-1 text-lg leading-snug">{lastQ.text}</p>
                <div className="mt-2 flex gap-3 text-[12px]">
                  {lastQ.textAlt && <button type="button" onClick={() => setShowAlt(!showAlt)} className="text-sky-300 hover:underline">{t("showTranslation")}</button>}
                  <button type="button" onClick={() => speak(lastQ.id, lastQ.text, lastQ.lang, lastQ.persona?.key ?? "x", lastQ.persona?.voice)} className="text-sky-300 hover:underline">{t("replay")}</button>
                </div>
                {showAlt && lastQ.textAlt && <p className="mt-2 text-slate-300">{lastQ.textAlt}</p>}
              </>
            ) : (
              <p className="animate-pulse text-slate-300">{t("waitingQ")}</p>
            )}
          </div>
          <form onSubmit={answer} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <label className="block text-[13px] font-medium">{t("answer")}</label>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder={t("answerPh")} className="w-full rounded border border-slate-300 p-2 text-[14px]" />
            {dict.interim && <p className="text-[13px] italic text-slate-500">{dict.interim}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded border border-slate-300 bg-white px-1 py-1 text-[13px]">
                  <option value="en">English</option>
                  <option value="zh-TW">繁體中文</option>
                </select>
                {micButton}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={end} className="rounded-full border border-red-300 px-4 py-1.5 text-sm text-red-700">{t("end")}</button>
                <button disabled={busy || !awaitingAnswer || !text.trim()} className="rounded-full bg-sky-500 px-5 py-1.5 text-sm font-bold text-white hover:bg-sky-600 disabled:opacity-50">
                  {busy ? t("waitingQ") : t("sendAnswer")}
                </button>
              </div>
            </div>
          </form>
        </>
      )}
      {err && <p className="text-[13px] text-red-700">{err}</p>}

      {current.turns.length > 0 && (
        <div>
          <h2 className="mb-2 font-semibold">{t("transcript")}</h2>
          <Transcript session={current} />
        </div>
      )}
    </div>
  );
}
