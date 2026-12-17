"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { MediaState } from "@/lib/media";
import { approveEmailDraft, controllerEmail, discardEmailDraft, requestJournalistDraft, setJournalistMode } from "@/app/actions/media";
import { EmailMessageCard, ThreadList, pName } from "../media/EmailParts";

const input = "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm";
type Lang = "en" | "zh-TW";

export function ConsoleEmail({ media, refresh, clock, claudeOn }: { media: MediaState; refresh: () => Promise<void>; clock: number; claudeOn: boolean }) {
  const t = useTranslations("console");
  const ti = useTranslations("inbox");
  const locale = useLocale();
  const [selected, setSelected] = useState<string | null>(null);
  const thread = media.threads.find((th) => th.id === selected) ?? null;
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});

  // Compose as journalist (new thread or follow-up in the selected one)
  const [personaId, setPersonaId] = useState(media.journalists.find((p) => p.kind === "JOURNALIST")?.id ?? media.journalists[0]?.id ?? "");
  const [subjectEn, setSubjectEn] = useState("");
  const [subjectZh, setSubjectZh] = useState("");
  const [deadline, setDeadline] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [body, setBody] = useState("");
  const [bodyAlt, setBodyAlt] = useState("");

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setMsg(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) setMsg(r.error ?? "error");
    await refresh();
    return r.ok;
  }

  async function sendAsJournalist(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() =>
      controllerEmail({
        exerciseId: media.exercise.id,
        threadId: thread?.id,
        personaId: thread ? undefined : personaId,
        subjectEn: thread ? undefined : subjectEn,
        subjectZh: thread ? undefined : subjectZh,
        deadlineAfterMin: !thread && Number(deadline) > 0 ? Math.round(Number(deadline)) : undefined,
        lang,
        body,
        bodyAlt,
      }),
    );
    if (ok) {
      setBody("");
      setBodyAlt("");
      setSubjectEn("");
      setSubjectZh("");
      setDeadline("");
    }
  }

  return (
    <div className="space-y-3 p-3">
      <label className="flex items-center gap-2 text-sm">
        {t("journalistMode")}
        <select value={media.exercise.journalistMode} onChange={(e) => run(() => setJournalistMode(media.exercise.id, e.target.value))} className="rounded border border-slate-300 bg-white px-1 py-0.5">
          {(["AUTO", "REVIEW", "MANUAL"] as const).map((m) => <option key={m} value={m}>{t(`modes.${m}`)}</option>)}
        </select>
      </label>
      {!claudeOn && <p className="text-[12px] text-slate-500">{t("claudeOff")}</p>}
      <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="rounded border border-slate-200">
          {media.threads.length ? <ThreadList threads={media.threads} selected={selected} onSelect={(id) => setSelected(id === selected ? null : id)} clock={clock} /> : <p className="p-3 text-sm text-slate-500">{t("noThreads")}</p>}
        </div>
        <div className="space-y-2">
          {thread && (
            <>
              <h3 className="font-bold">{locale === "zh-TW" ? thread.subjectZh : thread.subjectEn}</h3>
              {thread.messages.map((m) => (
                <EmailMessageCard
                  key={m.id}
                  m={m}
                  persona={thread.persona}
                  teamLabel={ti("you", { handle: media.exercise.teamHandle })}
                  footer={
                    m.status === "DRAFT" && (
                      <div className="mt-2 space-y-1">
                        <textarea value={edits[m.id] ?? m.body} onChange={(e) => setEdits((x) => ({ ...x, [m.id]: e.target.value }))} rows={5} className={input} />
                        <div className="flex gap-2">
                          <button disabled={busy} onClick={() => run(() => approveEmailDraft(m.id, edits[m.id] ?? m.body, m.bodyAlt ?? ""))} className="rounded bg-slate-900 px-2 py-0.5 text-[12px] text-white">{t("approve")}</button>
                          <button disabled={busy} onClick={() => run(() => discardEmailDraft(m.id))} className="rounded border border-slate-300 px-2 py-0.5 text-[12px]">{t("discard")}</button>
                        </div>
                      </div>
                    )
                  }
                />
              ))}
              {claudeOn && (
                <button disabled={busy} onClick={() => run(() => requestJournalistDraft(thread.id))} className="rounded bg-violet-700 px-3 py-1 text-[13px] font-semibold text-white disabled:opacity-50">
                  {busy ? t("drafting") : t("askClaude")}
                </button>
              )}
            </>
          )}
          <form onSubmit={sendAsJournalist} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            <h3 className="font-semibold">{thread ? `${t("followUp")}: ${pName(thread.persona, locale)}` : t("newEmail")}</h3>
            {!thread && (
              <>
                <select value={personaId} onChange={(e) => setPersonaId(e.target.value)} className={input}>
                  {media.journalists.map((p) => <option key={p.id} value={p.id}>{pName(p, locale)} {p.handle}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input value={subjectEn} onChange={(e) => setSubjectEn(e.target.value)} placeholder={t("subjectEn")} className={input} />
                  <input value={subjectZh} onChange={(e) => setSubjectZh(e.target.value)} placeholder={t("subjectZh")} className={input} />
                </div>
                <input value={deadline} onChange={(e) => setDeadline(e.target.value)} inputMode="numeric" placeholder={t("deadlineAfter")} className={input} />
              </>
            )}
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded border border-slate-300 bg-white px-1 text-[13px]">
              <option value="en">English</option>
              <option value="zh-TW">繁體中文</option>
            </select>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder={t("body")} className={input} />
            <textarea value={bodyAlt} onChange={(e) => setBodyAlt(e.target.value)} rows={3} placeholder={t("translation")} className={input} />
            <button disabled={busy || !body.trim()} className="rounded bg-slate-900 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50">{t("sendEmail")}</button>
          </form>
          {msg && <p className="text-[13px] text-red-700">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
