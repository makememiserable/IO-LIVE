"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { ExerciseState } from "@/lib/feed";
import { fireInject } from "@/app/actions/control";
import { clockLabel } from "../feed/format";
import type { ConsoleInject, ConsolePersona } from "./types";

const CHANNEL_STYLE: Record<string, string> = {
  FEED: "bg-sky-100 text-sky-800",
  EMAIL: "bg-violet-100 text-violet-800",
  PRESS: "bg-rose-100 text-rose-800",
  SITREP: "bg-slate-200 text-slate-800",
};

function InjectRow({ inj, persona, state, clock, refresh }: { inj: ConsoleInject; persona?: ConsolePersona; state: ExerciseState; clock: number; refresh: () => Promise<void> }) {
  const t = useTranslations("console");
  const tc = useTranslations("control");
  const td = useTranslations("dis");
  const locale = useLocale();
  const zh = locale === "zh-TW";
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [en, setEn] = useState(inj.contentEn);
  const [zhText, setZhText] = useState(inj.contentZh);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const releasedAt = state.released[inj.id];
  const isReleased = releasedAt !== undefined;
  const due = !isReleased && inj.offsetMin <= clock;
  const live = state.exercise.status === "RUNNING" || state.exercise.status === "PAUSED";

  async function fire() {
    setBusy(true);
    const edited = editing ? { contentEn: en, contentZh: zhText } : {};
    const r = await fireInject(state.exercise.id, inj.id, edited);
    setBusy(false);
    setMsg(r.ok ? null : r.error === "alreadyReleased" ? t("alreadyReleased") : r.error);
    setEditing(false);
    await refresh();
  }

  return (
    <li className={`rounded-lg border p-3 text-sm ${isReleased ? "border-slate-200 bg-slate-50 text-slate-500" : due ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"}`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-2 text-left">
        <span className="font-mono text-xs">{clockLabel(inj.offsetMin)}</span>
        <span className="font-mono text-xs font-semibold">{inj.serial}</span>
        <span className={`rounded px-1.5 text-[11px] font-medium ${CHANNEL_STYLE[inj.channel] ?? ""}`}>{tc(`channels.${inj.channel as "FEED"}`)}</span>
        <span className="min-w-0 flex-1 truncate">
          {persona ? persona.handle : ""}
          {inj.disinfo && <span className="ml-1 rounded bg-red-100 px-1 text-[11px] font-semibold text-red-800">{td(`infoTypeShort.${inj.disinfo.type}` as "infoTypeShort.DIS")}</span>}
          {inj.mediaCount > 0 && <span className="ml-1 text-[11px]">📎{inj.mediaCount}</span>}
        </span>
        <span className="shrink-0 text-[11px]">
          {isReleased ? t("released", { time: clockLabel(releasedAt) }) : due ? t("due") : t("upcoming", { time: clockLabel(inj.offsetMin - clock).replace("T+", "") })}
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {(inj.subjectEn || inj.subjectZh) && <p className="font-semibold">{zh ? inj.subjectZh : inj.subjectEn}</p>}
          {editing ? (
            <>
              <textarea value={en} onChange={(e) => setEn(e.target.value)} rows={4} className="w-full rounded border border-slate-300 p-1 text-[13px]" />
              <textarea value={zhText} onChange={(e) => setZhText(e.target.value)} rows={4} className="w-full rounded border border-slate-300 p-1 text-[13px]" />
            </>
          ) : (
            <p className="whitespace-pre-line text-[13px]">{zh ? inj.contentZh : inj.contentEn}</p>
          )}
          <p className="text-[12px]"><span className="font-semibold">{tc("expected")}: </span>{zh ? inj.expectedActionZh : inj.expectedActionEn}</p>
          {inj.disinfo && (
            <p className="rounded bg-red-50 p-2 text-[12px] text-red-900">
              <span className="font-semibold">{td(`infoType.${inj.disinfo.type}` as "infoType.DIS")} · {td(`technique.${inj.disinfo.technique}` as "technique.FABRICATED")} · {td(`amplify.${inj.disinfo.amplification}` as "amplify.NONE")}</span>
              <span className="block">{td("truth")}: {zh ? inj.disinfo.truthZh : inj.disinfo.truthEn}</span>
            </p>
          )}
          {inj.controllerNotes && <p className="rounded bg-amber-100 p-2 text-[12px] text-amber-900"><span className="font-semibold">{tc("notes")}: </span>{inj.controllerNotes}</p>}
          {!isReleased && live && (
            <div className="flex gap-2">
              <button disabled={busy} onClick={fire} className="rounded bg-slate-900 px-3 py-1 text-[13px] font-semibold text-white disabled:opacity-50">
                {editing ? t("fireEdited") : t("fire")}
              </button>
              {!editing && <button onClick={() => setEditing(true)} className="rounded border border-slate-300 px-3 py-1 text-[13px]">{t("edit")}</button>}
            </div>
          )}
          {msg && <p className="text-[12px] text-red-700">{msg}</p>}
        </div>
      )}
    </li>
  );
}

export function MselPanel({ injects, personas, state, clock, refresh }: { injects: ConsoleInject[]; personas: ConsolePersona[]; state: ExerciseState; clock: number; refresh: () => Promise<void> }) {
  const t = useTranslations("console");
  const byKey = new Map(personas.map((p) => [p.key, p]));
  return (
    <div>
      <h2 className="mb-2 text-lg font-bold">{t("msel")}</h2>
      <ol className="space-y-2">
        {injects.map((i) => (
          <InjectRow key={i.id} inj={i} persona={i.personaKey ? byKey.get(i.personaKey) : undefined} state={state} clock={clock} refresh={refresh} />
        ))}
      </ol>
    </div>
  );
}
