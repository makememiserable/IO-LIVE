"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { markThreadRead, replyEmail } from "@/app/actions/media";
import { useTrainee } from "../trainee/TraineeShell";
import { clockLabel } from "../feed/format";
import { DeadlineChip, EmailMessageCard, ThreadList, pName } from "./EmailParts";

export function Inbox() {
  const t = useTranslations("inbox");
  const locale = useLocale();
  const { media, clock } = useTrainee();
  const threads = media.state?.threads ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const thread = threads.find((th) => th.id === selected) ?? null;
  const [body, setBody] = useState("");
  const [lang, setLang] = useState<"en" | "zh-TW">("en");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ex = media.state?.exercise;
  const open = ex?.status === "RUNNING" || ex?.status === "PAUSED";

  useEffect(() => {
    if (thread?.unread) void markThreadRead(thread.id).then(() => media.refresh());
  }, [thread?.id, thread?.unread, media]);

  function select(id: string) {
    setSelected(id);
    setNote(null);
    setBody("");
    const th = threads.find((x) => x.id === id);
    if (th) setLang(th.persona.primaryLang === "zh-TW" ? "zh-TW" : "en");
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!thread) return;
    setBusy(true);
    const r = await replyEmail(thread.id, body, lang);
    setBusy(false);
    if (r.ok) {
      setBody("");
      setNote(t("journalistTyping"));
      await media.refresh();
    } else setNote(r.error === "notRunning" ? t("notRunning") : r.error);
  }

  const teamLabel = ex ? t("you", { handle: ex.teamHandle }) : "";
  return (
    <div className="flex min-h-[calc(100vh-6rem)]">
      <div className="w-72 shrink-0 border-r border-slate-200">
        <h1 className="border-b border-slate-200 px-4 py-3 text-xl font-bold">{t("title")}</h1>
        <ThreadList threads={threads} selected={selected} onSelect={select} clock={clock} />
      </div>
      <div className="min-w-0 flex-1">
        {!thread ? (
          <p className="p-6 text-slate-500">{t("select")}</p>
        ) : (
          <div className="space-y-3 p-4">
            <div>
              <h2 className="text-lg font-bold">{locale === "zh-TW" ? thread.subjectZh : thread.subjectEn}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
                <span>{pName(thread.persona, locale)} · {thread.persona.handle}</span>
                {thread.deadlineMin != null && <span className="font-mono">{t("deadline", { time: clockLabel(thread.deadlineMin) })}</span>}
                <DeadlineChip thread={thread} clock={clock} />
              </div>
            </div>
            {thread.messages.map((m) => (
              <EmailMessageCard key={m.id} m={m} persona={thread.persona} teamLabel={teamLabel} />
            ))}
            <form onSubmit={send} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <p className="text-[13px] text-slate-500">
                {t("to")}: <b>{pName(thread.persona, locale)}</b>
              </p>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={7}
                disabled={!open || busy}
                placeholder={t("replyPh", { name: pName(thread.persona, locale) })}
                className="w-full rounded border border-slate-300 p-2 text-[14px]"
              />
              <div className="flex items-center justify-between">
                <select value={lang} onChange={(e) => setLang(e.target.value as "en" | "zh-TW")} className="rounded border border-slate-300 bg-white px-1 py-0.5 text-[13px]">
                  <option value="en">English</option>
                  <option value="zh-TW">繁體中文</option>
                </select>
                <button disabled={!open || busy || !body.trim()} className="rounded-full bg-sky-500 px-5 py-1.5 text-sm font-bold text-white hover:bg-sky-600 disabled:opacity-50">
                  {busy ? t("sending") : t("send")}
                </button>
              </div>
              {!open && <p className="text-[12px] text-slate-500">{t("notRunning")}</p>}
              {note && <p className="text-[12px] text-slate-600" role="status">{note}</p>}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
