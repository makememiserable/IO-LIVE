import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n-helpers";
import { AppShell } from "@/components/AppShell";
import { createExercise } from "@/app/actions/control";
import { scenarioClock } from "@/lib/exercise";
import { clockLabel } from "@/components/feed/format";

export default async function ControlHome() {
  const session = await requireRole("CONTROLLER", "ADMIN");
  const [t, tx, tf, locale] = await Promise.all([getTranslations("control"), getTranslations("console"), getTranslations("feed"), getLocale()]);
  const exercises = await db.exercise.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { scenario: true, _count: { select: { participants: true } } },
  });
  const scenarios = await db.scenario.findMany({
    where: { archived: false },
    orderBy: { titleEn: "asc" },
    include: { _count: { select: { injects: true, personas: true } } },
  });

  return (
    <AppShell session={session} path="/control">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 text-slate-600">{t("intro")}</p>
      <h2 className="mt-6 text-sm font-semibold">{tx("exercises")}</h2>
      <div className="mt-2 grid gap-3 lg:grid-cols-[1fr_360px]">
        <ul className="space-y-2">
          {exercises.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{e.name}</p>
                <p className="text-xs text-slate-500">
                  {pick(locale, e.scenario.titleEn, e.scenario.titleZh)} · {tf(`status.${e.status as "RUNNING"}`)} · {clockLabel(scenarioClock(e))} · {e.speed}× ·{" "}
                  {tx("participants", { count: e._count.participants })}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {e.status !== "PLANNED" && (
                  <Link href={`/control/exercises/${e.id}/aar`} className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100">
                    {tx("aar")}
                  </Link>
                )}
                <Link href={`/control/exercises/${e.id}`} className="rounded bg-slate-900 px-3 py-1 text-sm text-white hover:bg-slate-700">
                  {t("open")}
                </Link>
              </div>
            </li>
          ))}
        </ul>
        <form action={createExercise} className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <h3 className="font-semibold">{tx("newExercise")}</h3>
          <label className="block">
            {tx("name")}
            <input name="name" required maxLength={80} className="mt-1 w-full rounded border border-slate-300 px-2 py-1" />
          </label>
          <label className="block">
            {tx("scenario")}
            <select name="scenarioId" className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1">
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>{pick(locale, s.titleEn, s.titleZh)}</option>
              ))}
            </select>
          </label>
          <label className="block">
            {tx("speed")}
            <select name="speed" defaultValue="10" className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1">
              {[1, 2, 5, 10, 20, 30, 60].map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500">{tx("speedHint")}</p>
          <button className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700">{tx("create")}</button>
        </form>
      </div>

      <h2 className="mt-8 text-sm font-semibold">{t("scenarios")}</h2>
      <ul className="mt-2 grid gap-3 md:grid-cols-2">
        {scenarios.map((s) => (
          <li key={s.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="font-semibold">{pick(locale, s.titleEn, s.titleZh)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {s.hazard} · {s.region} · {t("hours", { count: s.durationH })} · {t("injects", { count: s._count.injects })} ·{" "}
              {t("personas", { count: s._count.personas })} · v{s.version}
            </p>
            <Link href={`/control/scenarios/${s.slug}`} className="mt-3 inline-block rounded bg-slate-900 px-3 py-1 text-sm text-white hover:bg-slate-700">
              {t("open")}
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
