import { getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n-helpers";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { activeExerciseFor } from "@/lib/exercise";

export default async function TraineeHome() {
  const session = await requireRole("TRAINEE", "CONTROLLER", "ADMIN");
  const [t, tc, locale] = await Promise.all([getTranslations("trainee"), getTranslations("common"), getLocale()]);
  const tf = await getTranslations("feed");
  const exercise = await activeExerciseFor(session.uid);
  const scenario = exercise
    ? await db.scenario.findUnique({ where: { id: exercise.scenarioId }, include: { objectives: { orderBy: { key: "asc" } } } })
    : null;

  const debriefs = session.role === "TRAINEE" ? await db.exercise.count({ where: { status: "ENDED", debriefOpen: true, participants: { some: { userId: session.uid } } } }) : 0;
  const ta = await getTranslations("aar");
  const tools = [
    { title: t("feed"), desc: t("feedDesc"), href: exercise ? "/trainee/feed" : null },
    { title: t("inbox"), desc: t("inboxDesc"), href: exercise ? "/trainee/inbox" : null },
    { title: t("press"), desc: t("pressDesc"), href: exercise ? "/trainee/press" : null },
  ];

  return (
    <AppShell session={session} path="/trainee">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 max-w-3xl text-slate-600">{t("intro")}</p>

      {debriefs > 0 && (
        <Link href="/trainee/debrief" className="mt-6 block rounded-lg border border-emerald-300 bg-emerald-50 p-4 hover:bg-emerald-100">
          <p className="font-semibold">{ta("debriefPageTitle")}</p>
          <p className="text-sm text-slate-700">{ta("debriefReady")}</p>
        </Link>
      )}

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("scenario")}</h2>
        {scenario ? (
          <>
            <p className="mt-1 text-xl font-semibold">{pick(locale, scenario.titleEn, scenario.titleZh)}</p>
            <p className="mt-2 max-w-4xl leading-relaxed text-slate-700">{pick(locale, scenario.summaryEn, scenario.summaryZh)}</p>
            <h3 className="mt-5 text-sm font-semibold">{t("objectives")}</h3>
            <ul className="mt-2 grid gap-2 md:grid-cols-2">
              {scenario.objectives.map((o) => (
                <li key={o.key} className="rounded border border-slate-200 p-3 text-sm">
                  <span className="font-mono text-xs text-slate-500">{o.key}</span>
                  <span className="ml-2 font-medium">{pick(locale, o.titleEn, o.titleZh)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-slate-600">{tf("noExercise")}</p>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold">{t("tools")}</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-3">
          {tools.map((x) => (
            <div key={x.title} className={`rounded-lg border bg-white p-4 ${x.href ? "border-slate-300" : "border-dashed border-slate-300"}`}>
              <p className="font-semibold">{x.title}</p>
              <p className="mt-1 text-sm text-slate-600">{x.desc}</p>
              {x.href ? (
                <Link href={x.href} className="mt-3 inline-block rounded-full bg-sky-500 px-4 py-1.5 text-sm font-bold text-white hover:bg-sky-600">
                  {tf("open")}
                </Link>
              ) : (
                <p className="mt-3 text-xs text-slate-400">{tc("comingSoon")}</p>
              )}
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
