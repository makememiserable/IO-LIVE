"use client";

import { useLocale } from "next-intl";
import type { MediaPersona } from "@/lib/media";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const SKIN = ["#f1c7a5", "#e0ac83", "#c68a62", "#8d5a3b", "#f5d6bd", "#d9a57e"];
const HAIR = ["#1f1a17", "#3b2a20", "#5a3b25", "#111111", "#7a5a3a", "#2b2b2b"];
const SHIRT: Record<string, string> = { JOURNALIST: "#3f5f8a", MEDIA: "#8a3f3f", OFFICIAL: "#2b3a55" };

/**
 * A simple animated "video tile" for an AI journalist. This is the built-in, free
 * avatar; a third-party video avatar service can replace it behind the same props.
 */
export function JournalistAvatar({ persona, speaking, active, outlet }: { persona: MediaPersona; speaking: boolean; active: boolean; outlet?: string }) {
  const locale = useLocale();
  const h = hash(persona.key);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const longHair = (h >> 5) % 2 === 0;
  const shirt = SHIRT[persona.kind] ?? "#4b5563";
  const name = locale === "zh-TW" ? persona.nameZh : persona.nameEn;
  return (
    <figure className={`relative overflow-hidden rounded-xl bg-gradient-to-b from-slate-700 to-slate-900 ${active ? "ring-4 ring-amber-400" : ""}`}>
      <svg viewBox="0 0 160 120" className="block w-full" role="img" aria-label={name}>
        <rect width="160" height="120" fill="transparent" />
        {/* shoulders */}
        <path d="M30 120 Q32 88 80 84 Q128 88 130 120 Z" fill={shirt} />
        <path d="M70 86 L80 100 L90 86 Z" fill="#f8fafc" opacity="0.9" />
        {/* neck */}
        <rect x="72" y="70" width="16" height="18" rx="6" fill={skin} />
        {/* back hair */}
        {longHair && <path d="M52 48 Q50 82 62 86 L98 86 Q110 82 108 48 Z" fill={hair} />}
        {/* head */}
        <ellipse cx="80" cy="50" rx="25" ry="29" fill={skin} />
        {/* hair top */}
        <path d={longHair ? "M54 46 Q56 18 80 18 Q104 18 106 46 Q96 32 80 32 Q64 32 54 46 Z" : "M56 42 Q58 20 80 20 Q102 20 104 42 Q96 30 80 30 Q64 30 56 42 Z"} fill={hair} />
        {/* eyes (blink) */}
        <g className="origin-center [animation:blink_5s_infinite]" style={{ transformBox: "fill-box" }}>
          <ellipse cx="70" cy="50" rx="3" ry="3.2" fill="#1f2937" />
          <ellipse cx="90" cy="50" rx="3" ry="3.2" fill="#1f2937" />
        </g>
        <path d="M65 43 Q70 40 75 43 M85 43 Q90 40 95 43" stroke={hair} strokeWidth="1.6" fill="none" />
        {/* mouth: opens and closes while speaking */}
        <ellipse cx="80" cy="66" rx="6" ry="2.5" fill="#7f1d1d" className={speaking ? "[animation:talk_0.22s_ease-in-out_infinite_alternate]" : ""} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
        {/* microphone with outlet flag */}
        <rect x="112" y="78" width="6" height="40" rx="2" fill="#111827" />
        <circle cx="115" cy="76" r="7" fill="#374151" />
        <rect x="106" y="86" width="18" height="10" rx="1.5" fill={shirt} stroke="#f8fafc" strokeWidth="0.6" />
      </svg>
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1 pt-4 text-white">
        <p className="truncate text-[12px] font-semibold leading-tight">{name}</p>
        {outlet && <p className="truncate text-[10px] uppercase tracking-wide text-slate-300">{outlet}</p>}
      </figcaption>
      {speaking && <span className="absolute right-2 top-2 h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />}
    </figure>
  );
}
