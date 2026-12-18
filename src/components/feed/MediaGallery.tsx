"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { FeedMedia } from "@/lib/feed";

/** Small permanent mark on every photo and video, so a screenshot still says it is exercise material. */
export function ExerciseMark() {
  return (
    <span aria-hidden className="pointer-events-none absolute left-1.5 top-1.5 z-10 rounded bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-black shadow">
      Exercise · 演習
    </span>
  );
}

/** X-style media grid: one, two, three or four items; click a photo to see it full size. */
export function MediaGallery({ media, sensitive }: { media: FeedMedia[]; sensitive?: string | null }) {
  const t = useTranslations("dis");
  const locale = useLocale();
  const [open, setOpen] = useState<FeedMedia | null>(null);
  const [revealed, setRevealed] = useState(!sensitive);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!media.length) return null;
  const alt = (m: FeedMedia) => (locale === "zh-TW" ? m.altZh || m.altEn : m.altEn || m.altZh);
  const grid = media.length === 1 ? "grid-cols-1" : "grid-cols-2";

  return (
    <>
      <div className={`relative mt-2 grid ${grid} gap-0.5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100`}>
        {media.map((m, i) => (
          <div key={m.id} className={`relative ${media.length === 3 && i === 0 ? "row-span-2" : ""} ${media.length === 1 ? "" : "aspect-square"}`}>
            <ExerciseMark />
            {m.kind === "VIDEO" ? (
              <video src={`${m.url}#t=0.1`} controls preload="metadata" playsInline aria-label={alt(m)} className={`h-full w-full bg-black object-contain ${media.length === 1 ? "max-h-[480px]" : ""}`} />
            ) : (
              <button type="button" onClick={() => setOpen(m)} className="block h-full w-full" aria-label={t("openPhoto")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- served by our own authenticated route */}
                <img src={m.url} alt={alt(m)} loading="lazy" className={`h-full w-full object-cover ${media.length === 1 ? "max-h-[520px] object-contain" : ""}`} />
              </button>
            )}
          </div>
        ))}
        {!revealed && (
          <button type="button" onClick={() => setRevealed(true)} className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 bg-slate-900/85 px-6 text-center text-white backdrop-blur-xl">
            <span className="text-sm font-bold">{sensitive}</span>
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">{t("showAnyway")}</span>
          </button>
        )}
      </div>
      {open && (
        <div role="dialog" aria-modal className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4" onClick={() => setOpen(null)}>
          <div className="relative max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <ExerciseMark />
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own authenticated route */}
            <img src={open.url} alt={alt(open)} className="max-h-[85vh] max-w-full object-contain" />
            {alt(open) && <p className="mt-2 text-center text-sm text-slate-200">{alt(open)}</p>}
          </div>
          <button type="button" onClick={() => setOpen(null)} className="absolute right-4 top-4 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold text-white hover:bg-white/30">
            {t("close")}
          </button>
        </div>
      )}
    </>
  );
}
