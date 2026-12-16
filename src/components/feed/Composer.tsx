"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { FeedAuthor, FeedPost } from "@/lib/feed";
import { createTeamPost } from "@/app/actions/feed";
import { Avatar, AuthorLine } from "./PostCard";

export type ComposeMode = { kind: "post" } | { kind: "reply"; post: FeedPost } | { kind: "quote"; post: FeedPost };

export function Composer({
  exerciseId,
  team,
  mode,
  disabled,
  onDone,
}: {
  exerciseId: string;
  team: FeedAuthor;
  mode: ComposeMode;
  disabled: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("feed");
  const locale = useLocale();
  const [text, setText] = useState("");
  const [lang, setLang] = useState<"en" | "zh-TW">(locale === "zh-TW" ? "zh-TW" : "en");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    const r = await createTeamPost({
      exerciseId,
      content: text,
      lang,
      parentId: mode.kind === "reply" ? mode.post.id : undefined,
      repostOfId: mode.kind === "quote" ? mode.post.id : undefined,
    });
    setBusy(false);
    if (r.ok) {
      setText("");
      onDone();
    } else setErr(r.error === "notRunning" ? t("notRunning") : t("error"));
  }

  const placeholder = mode.kind === "reply" ? t("replyPlaceholder") : mode.kind === "quote" ? t("quotePlaceholder") : t("composePlaceholder", { handle: team.handle });
  const over = text.length > 280;
  return (
    <form onSubmit={submit} className="border-b border-slate-200 px-4 py-3">
      {mode.kind !== "post" && (
        <div className="mb-2 rounded-lg bg-slate-50 p-2 text-[13px]">
          <AuthorLine author={mode.post.author} />
          <p className="line-clamp-2 text-slate-600">{mode.post.content}</p>
        </div>
      )}
      <div className="flex gap-3">
        <Avatar author={team} />
        <div className="flex-1">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            disabled={disabled || busy}
            rows={mode.kind === "post" ? 3 : 2}
            maxLength={560}
            className="w-full resize-none bg-transparent text-[17px] outline-none placeholder:text-slate-400"
          />
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <label className="flex items-center gap-1 text-[13px] text-slate-500">
              {t("lang")}
              <select value={lang} onChange={(e) => setLang(e.target.value as "en" | "zh-TW")} className="rounded border border-slate-200 bg-white px-1 py-0.5">
                <option value="en">English</option>
                <option value="zh-TW">繁體中文</option>
              </select>
            </label>
            <div className="flex items-center gap-3">
              <span className={`text-[13px] ${over ? "text-red-600" : "text-slate-400"}`}>{t("chars", { count: text.length })}</span>
              {mode.kind !== "post" && (
                <button type="button" onClick={onDone} className="rounded-full px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">
                  {t("cancel")}
                </button>
              )}
              <button disabled={disabled || busy || !text.trim()} className="rounded-full bg-sky-500 px-4 py-1.5 text-sm font-bold text-white hover:bg-sky-600 disabled:opacity-50">
                {mode.kind === "reply" ? t("reply") : t("post")}
              </button>
            </div>
          </div>
          {disabled && <p className="mt-1 text-[12px] text-slate-500">{t("notRunning")}</p>}
          {err && <p className="mt-1 text-[12px] text-red-700">{err}</p>}
        </div>
      </div>
    </form>
  );
}
