"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { FeedAuthor, FeedPost } from "@/lib/feed";
import { translatePost } from "@/app/actions/feed";
import { avatarColor, clockLabel, compactCount, initials } from "./format";
import { MediaGallery } from "./MediaGallery";

export function Avatar({ author, size = 40 }: { author: FeedAuthor; size?: number }) {
  const locale = useLocale();
  const name = locale === "zh-TW" ? author.nameZh : author.name;
  return (
    <div
      aria-hidden
      style={{ width: size, height: size }}
      className={`${avatarColor(author.kind)} flex shrink-0 items-center justify-center rounded-full text-xs font-bold uppercase text-white`}
    >
      {initials(name)}
    </div>
  );
}

export function AuthorLine({ author, min }: { author: FeedAuthor; min?: number }) {
  const locale = useLocale();
  const name = locale === "zh-TW" ? author.nameZh : author.name;
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-1 text-[15px]">
      <span className="truncate font-bold">{name}</span>
      {author.verified && (
        <svg viewBox="0 0 24 24" aria-label="verified" className="h-4 w-4 self-center fill-sky-500">
          <path d="M22.5 12.5c0-1.58-.88-2.95-2.18-3.65.15-.44.23-.91.23-1.4 0-2.21-1.71-4-3.83-4-.47 0-.92.08-1.34.25C14.77 2.38 13.48 1.5 12 1.5s-2.77.88-3.38 2.2c-.42-.17-.87-.25-1.34-.25-2.12 0-3.83 1.79-3.83 4 0 .49.08.96.23 1.4-1.3.7-2.18 2.07-2.18 3.65 0 1.5.8 2.8 2 3.52-.03.25-.05.5-.05.76 0 2.21 1.71 4 3.83 4 .47 0 .92-.09 1.34-.25.61 1.31 1.9 2.22 3.38 2.22s2.77-.91 3.38-2.22c.42.16.87.25 1.34.25 2.12 0 3.83-1.79 3.83-4 0-.26-.02-.51-.05-.76 1.2-.72 2-2.02 2-3.52zm-12.36 4.74-3.83-3.83 1.41-1.41 2.42 2.42 5.6-5.6 1.41 1.41-7.01 7.01z" />
        </svg>
      )}
      <span className="truncate text-slate-500">{author.handle}</span>
      {min !== undefined && <span className="text-slate-500">· {clockLabel(min)}</span>}
    </div>
  );
}

function Action({ label, count, active, activeClass, onClick, icon }: { label: string; count?: number; active?: boolean; activeClass?: string; onClick?: () => void; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`group flex items-center gap-1 text-[13px] ${active ? activeClass : "text-slate-500"} enabled:hover:text-sky-600 disabled:opacity-60`}
    >
      <span className="rounded-full p-1.5 group-enabled:group-hover:bg-sky-50">{icon}</span>
      {count !== undefined && <span>{compactCount(count)}</span>}
    </button>
  );
}

const I = {
  reply: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M1.75 10c0-4.42 3.58-8 8-8h4.37c4.42 0 8.13 3.58 8.13 8.01 0 2.91-1.58 5.6-4.13 7.01L9.75 21.5v-3.5h-.1c-4.42.1-7.9-3.47-7.9-8zm8-6c-3.32 0-6 2.69-6 6 0 3.37 2.77 6.08 6.11 6h1.89v2.08l5.13-2.84c1.9-1.06 3.12-3.06 3.12-5.23C20.25 6.68 17.53 4 14.12 4H9.75z" /></svg>,
  repost: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M4.5 3.88l4.43 4.14-1.37 1.46L5.5 7.55V16c0 1.1.9 2 2 2H13v2H7.5c-2.21 0-4-1.79-4-4V7.55L1.44 9.48.07 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.21 0 4 1.79 4 4v8.45l2.06-1.93 1.37 1.46-4.43 4.14-4.43-4.14 1.37-1.46 2.06 1.93V8c0-1.1-.9-2-2-2z" /></svg>,
  like: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M16.7 3.5c-1.8 0-3.4.9-4.7 2.6-1.3-1.7-2.9-2.6-4.7-2.6C4.3 3.5 2 6 2 9.1c0 5.4 8.6 10.8 9.4 11.3l.6.4.6-.4c.8-.5 9.4-5.9 9.4-11.3 0-3.1-2.3-5.6-5.3-5.6zM12 18.4C9 16.4 4 12.4 4 9.1 4 7.1 5.5 5.5 7.3 5.5c1.5 0 2.8 1 3.8 2.9l.9 1.7.9-1.7c1-1.9 2.3-2.9 3.8-2.9 1.8 0 3.3 1.6 3.3 3.6 0 3.3-5 7.3-8 9.3z" /></svg>,
  liked: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M16.7 3.5c-1.8 0-3.4.9-4.7 2.6-1.3-1.7-2.9-2.6-4.7-2.6C4.3 3.5 2 6 2 9.1c0 5.4 8.6 10.8 9.4 11.3l.6.4.6-.4c.8-.5 9.4-5.9 9.4-11.3 0-3.1-2.3-5.6-5.3-5.6z" /></svg>,
  views: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z" /></svg>,
  shield: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M12 1.5 3.5 5v6.2c0 5.2 3.6 10 8.5 11.3 4.9-1.3 8.5-6.1 8.5-11.3V5L12 1.5zm6.5 9.7c0 4.1-2.7 7.9-6.5 9.2-3.8-1.3-6.5-5.1-6.5-9.2V6.3L12 3.7l6.5 2.6v4.9zM11 7h2v6h-2V7zm0 8h2v2h-2v-2z" /></svg>,
  quote: <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current"><path d="M14.23 2.854c.98-.977 2.56-.977 3.54 0l3.38 3.378c.97.977.97 2.559 0 3.536L9.91 21H3v-6.914L14.23 2.854zm2.12 1.414c-.19-.195-.51-.195-.7 0L5 14.914V19h4.09L19.73 8.354c.2-.196.2-.512 0-.708l-3.38-3.378z" /></svg>,
};

export type PostHandlers = {
  onReply?: (p: FeedPost) => void;
  onRepost?: (p: FeedPost) => void;
  onQuote?: (p: FeedPost) => void;
  onLike?: (p: FeedPost) => void;
  onReplyAsPersona?: (p: FeedPost) => void;
  onAssess?: (p: FeedPost) => void;
};

/** Platform label shown on a post the simulated platform acted on. */
function LabelBanner({ reason, removed }: { reason: string; removed?: boolean }) {
  const t = useTranslations("dis");
  return (
    <div className={`mt-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-[13px] ${removed ? "border-red-300 bg-red-50 text-red-900" : "border-slate-300 bg-slate-50 text-slate-800"}`}>
      <span aria-hidden>{removed ? "⛔" : "⚠️"}</span>
      <span>
        <b>{removed ? t("removedControl") : t(`labelTitle.${reason || "FALSE"}` as "labelTitle.FALSE")}</b>
        <span className="block text-slate-600">{t(`labelText.${reason || "FALSE"}` as "labelText.FALSE")}</span>
      </span>
    </div>
  );
}

function Tombstone() {
  const t = useTranslations("dis");
  return <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-[14px] text-slate-600">{t("removedNotice")}</div>;
}

export function PostCard({ post, handlers, showAuthorship }: { post: FeedPost; handlers: PostHandlers; showAuthorship: boolean }) {
  const t = useTranslations("feed");
  const tc = useTranslations("console");
  const td = useTranslations("dis");
  const [alt, setAlt] = useState<string | null>(null);
  const [showAlt, setShowAlt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // A plain repost (no comment) shows the original post, with a "reposted" line.
  const isPlainRepost = post.repostOf && !post.content;
  const shown = isPlainRepost ? { ...post.repostOf!, contentAlt: null } : null;

  async function toggleTranslation() {
    if (showAlt) return setShowAlt(false);
    if (post.contentAlt || alt) return setShowAlt(true);
    setBusy(true);
    setErr(null);
    const r = await translatePost(post.id);
    setBusy(false);
    if (r.ok) {
      setAlt(r.data);
      setShowAlt(true);
    } else setErr(r.error);
  }

  if (isPlainRepost && shown) {
    return (
      <article className="border-b border-slate-200 px-4 py-3">
        <p className="mb-1 ml-12 text-[13px] font-semibold text-slate-500">
          {I.repost} <span className="align-middle">{t("reposted", { name: post.author.handle })}</span>
          {showAuthorship && post.writtenBy && <span className="ml-2 font-normal">· {t("writtenBy", { name: post.writtenBy })}</span>}
        </p>
        {post.repostOf!.removed ? (
          <div className="ml-12"><Tombstone /></div>
        ) : (
          <div className="flex gap-3">
            <Avatar author={shown.author} />
            <div className="min-w-0 flex-1">
              <AuthorLine author={shown.author} />
              {post.repostOf!.label === "LABELLED" && <LabelBanner reason={post.repostOf!.labelReason} />}
              <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{shown.content}</p>
              <MediaGallery media={post.repostOf!.media} sensitive={post.repostOf!.label === "LABELLED" ? td("labelCover") : null} />
            </div>
          </div>
        )}
      </article>
    );
  }

  const translation = post.contentAlt ?? alt;
  if (post.removed) {
    return (
      <article className="border-b border-slate-200 px-4 py-3">
        <Tombstone />
      </article>
    );
  }
  const canAssess = handlers.onAssess && post.author.type !== "team";
  return (
    <article className="border-b border-slate-200 px-4 py-3 hover:bg-slate-50/60">
      <div className="flex gap-3">
        <Avatar author={post.author} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <AuthorLine author={post.author} min={post.scenarioMin} />
            <span className="flex shrink-0 gap-1">
              {post.disinfo && (
                <span className="rounded bg-red-100 px-1.5 text-[11px] font-semibold text-red-800" title={td(`technique.${post.disinfo.technique}` as "technique.FABRICATED")}>
                  {td(`infoTypeShort.${post.disinfo.infoType}` as "infoTypeShort.DIS")} · {td(`technique.${post.disinfo.technique}` as "technique.FABRICATED")}
                </span>
              )}
              {post.injectSerial && <span className="rounded bg-amber-100 px-1.5 font-mono text-[11px] text-amber-900">{post.injectSerial}</span>}
            </span>
          </div>
          {post.replyTo && <p className="text-[13px] text-slate-500">{t("replyingTo", { handle: post.replyTo.handle })}</p>}
          {showAuthorship && post.writtenBy && <p className="text-[12px] text-slate-400">{t("writtenBy", { name: post.writtenBy })}</p>}
          {post.label === "LABELLED" && <LabelBanner reason={post.labelReason} />}
          {post.label === "REMOVED" && <LabelBanner reason={post.labelReason} removed />}
          {post.content && <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-snug">{post.content}</p>}
          <MediaGallery media={post.media} sensitive={post.label === "LABELLED" && post.labelReason !== "CONTEXT" ? td("labelCover") : null} />
          {post.repostOf && (
            <div className="mt-2 rounded-xl border border-slate-200 p-3">
              {post.repostOf.removed ? (
                <p className="text-[14px] text-slate-600">{td("removedNotice")}</p>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Avatar author={post.repostOf.author} size={20} />
                    <AuthorLine author={post.repostOf.author} />
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-snug">{post.repostOf.content}</p>
                  <MediaGallery media={post.repostOf.media} sensitive={post.repostOf.label === "LABELLED" ? td("labelCover") : null} />
                </>
              )}
            </div>
          )}
          {post.note && (
            <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-[14px]">
              <p className="mb-1 flex items-center gap-1 text-[13px] font-bold text-slate-800">👥 {td("noteTitle")}</p>
              <p className="whitespace-pre-wrap break-words">{post.note.body}</p>
              {post.note.bodyAlt && <p className="mt-1 whitespace-pre-wrap break-words text-[13px] text-slate-600">{post.note.bodyAlt}</p>}
            </div>
          )}
          {post.content && (
            <button type="button" onClick={toggleTranslation} className="mt-1 text-[13px] text-sky-600 hover:underline">
              {busy ? t("translating") : showAlt ? t("hideTranslation") : t("showTranslation")}
            </button>
          )}
          {post.flags > 0 && (
            <button type="button" onClick={handlers.onAssess && (() => handlers.onAssess!(post))} disabled={!handlers.onAssess} className="ml-3 mt-1 text-[12px] font-semibold text-orange-700 enabled:hover:underline">
              ⚑ {td("flags", { count: post.flags })}
            </button>
          )}
          {err && <p className="text-[12px] text-red-700">{err}</p>}
          {showAlt && translation && <p className="mt-1 whitespace-pre-wrap break-words border-l-2 border-slate-200 pl-2 text-[14px] text-slate-600">{translation}</p>}
          <div className="mt-1 flex max-w-md justify-between">
            <Action label={t("reply")} count={post.replies} icon={I.reply} onClick={handlers.onReply && (() => handlers.onReply!(post))} />
            <Action label={t("repost")} count={post.reposts} icon={I.repost} onClick={handlers.onRepost && (() => handlers.onRepost!(post))} />
            <Action label={t("quote")} icon={I.quote} onClick={handlers.onQuote && (() => handlers.onQuote!(post))} />
            <Action label={t("like")} count={post.likes} active={post.likedByMe} activeClass="text-pink-600" icon={post.likedByMe ? I.liked : I.like} onClick={handlers.onLike && (() => handlers.onLike!(post))} />
            <Action label={td("views")} count={post.views} icon={I.views} />
            {canAssess && (
              <button type="button" onClick={() => handlers.onAssess!(post)} title={td("assessHint")} className="flex items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-orange-700 hover:bg-orange-50">
                {I.shield}
                <span>{td("assess")}</span>
              </button>
            )}
            {handlers.onReplyAsPersona && (
              <button type="button" onClick={() => handlers.onReplyAsPersona!(post)} className="text-[12px] text-amber-700 hover:underline">
                {tc("replyAsPersona")}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
