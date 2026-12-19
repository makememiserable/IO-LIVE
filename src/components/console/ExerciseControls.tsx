"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ExerciseState } from "@/lib/feed";
import { jumpClock, setExerciseSpeed, setExerciseStatus } from "@/app/actions/control";
import { ClockCard } from "../feed/SidePanels";

const SPEEDS = [1, 2, 5, 10, 20, 30, 60];

export function ExerciseControls({ state, clock, refresh }: { state: ExerciseState; clock: number; refresh: () => Promise<void> }) {
  const t = useTranslations("console");
  const [busy, setBusy] = useState(false);
  const [jumpH, setJumpH] = useState("");
  const { id, status, speed } = state.exercise;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    await fn();
    await refresh();
    setBusy(false);
  }
  const btn = "rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50";
  return (
    <div className="space-y-3">
      <ClockCard state={state} clock={clock} />
      <div className="flex flex-wrap gap-2">
        {status === "PLANNED" && <button disabled={busy} onClick={() => run(() => setExerciseStatus(id, "start"))} className={`${btn} bg-emerald-600 text-white`}>{t("start")}</button>}
        {status === "RUNNING" && <button disabled={busy} onClick={() => run(() => setExerciseStatus(id, "pause"))} className={`${btn} bg-amber-500 text-black`}>{t("pause")}</button>}
        {status === "PAUSED" && <button disabled={busy} onClick={() => run(() => setExerciseStatus(id, "resume"))} className={`${btn} bg-emerald-600 text-white`}>{t("resume")}</button>}
        {status !== "ENDED" && status !== "PLANNED" && (
          <button disabled={busy} onClick={() => confirm(t("confirmEnd")) && run(() => setExerciseStatus(id, "end"))} className={`${btn} border border-red-300 text-red-700`}>
            {t("end")}
          </button>
        )}
        {status !== "PLANNED" && (
          <Link href={`/control/exercises/${id}/aar`} className={`${btn} ${status === "ENDED" ? "bg-slate-900 text-white" : "border border-slate-300"}`}>
            {t("aar")}
          </Link>
        )}
      </div>
      {status !== "ENDED" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-1">
            {t("speed")}
            <select value={speed} disabled={busy} onChange={(e) => run(() => setExerciseSpeed(id, Number(e.target.value)))} className="rounded border border-slate-300 bg-white px-1 py-0.5">
              {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
          </label>
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              const h = Number(jumpH);
              if (h > 0) run(() => jumpClock(id, h * 60)).then(() => setJumpH(""));
            }}
          >
            {t("jump")} T+
            <input value={jumpH} onChange={(e) => setJumpH(e.target.value)} inputMode="decimal" placeholder="h" className="w-14 rounded border border-slate-300 px-1 py-0.5" />
            <button disabled={busy || !jumpH} className="rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50">{t("jumpGo")}</button>
          </form>
        </div>
      )}
      <p className="text-[12px] text-slate-500">{t("speedHint")}</p>
    </div>
  );
}
