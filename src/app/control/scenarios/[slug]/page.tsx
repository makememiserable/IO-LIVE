import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatOffset, pick } from "@/lib/i18n-helpers";
import { AppShell } from "@/components/AppShell";

const CHANNEL_STYLE: Record<string, string> = {
  FEED: "bg-sky-100 text-sky-800",
  EMAIL: "bg-violet-100 text-violet-800",
  PRESS: "bg-rose-100 text-rose-800",
  SITREP: "bg-slate-200 text-slate-800",
};

export default async function ScenarioDetail({ params }: { params: Promise<{ slug: string }> }) {
  const session = await requireRole("CONTROLLER", "ADMIN");
  const { slug } = await params;
  const [t, locale] = await Promise.all([getTranslations("control"), getLocale()]);
  const scenario = await db.scenario.findUnique({
    where: { slug },
    include: { injects: { orderBy: { offsetMin: "asc" } }, personas: { orderBy: { kind: "asc" } } },
  });
  if (!scenario) notFound();
  const personaByKey = new Map(scenario.personas.map((p) => [p.key, p]));

  return (
    <AppShell session={session} path={`/control/scenarios/${slug}`}>
      <Link href="/control" className="text-sm text-slate-500 hover:underline">← {t("back")}</Link>
      <h1 className="mt-2 text-2xl font-bold">{pick(locale, scenario.titleEn, scenario.titleZh)}</h1>
      <p className="mt-2 max-w-4xl text-slate-700">{pick(locale, scenario.summaryEn, scenario.summaryZh)}</p>

      <h2 className="mt-8 text-lg font-semibold">{t("msel")}</h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-3 py-2">{t("time")}</th>
              <th className="px-3 py-2">{t("serial")}</th>
              <th className="px-3 py-2">{t("channel")}</th>
              <th className="px-3 py-2">{t("from")}</th>
              <th className="px-3 py-2">{t("content")}</th>
              <th className="px-3 py-2">{t("expected")}</th>
            </tr>
          </thead>
          <tbody>
            {scenario.injects.map((i) => {
              const p = i.personaKey ? personaByKey.get(i.personaKey) : null;
              const subject = pick(locale, i.subjectEn, i.subjectZh);
              return (
                <tr key={i.id} className="border-t border-slate-200 align-top">
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">
                    {formatOffset(i.offsetMin)}
                    <div className="text-slate-400">{i.phase}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{i.serial}</td>
                  <td className="px-3 py-3">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${CHANNEL_STYLE[i.channel] ?? ""}`}>{t(`channels.${i.channel}`)}</span>
                  </td>
                  <td className="px-3 py-3 text-xs">
                    {p ? (
                      <>
                        <div className="font-medium">{pick(locale, p.nameEn, p.nameZh)}</div>
                        <div className="text-slate-500">{p.handle}</div>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="min-w-[22rem] px-3 py-3">
                    {subject && <div className="mb-1 font-semibold">{subject}</div>}
                    <p className="whitespace-pre-line">{pick(locale, i.contentEn, i.contentZh)}</p>
                    {i.controllerNotes && (
                      <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-900">
                        <span className="font-semibold">{t("notes")}: </span>
                        {i.controllerNotes}
                      </p>
                    )}
                  </td>
                  <td className="min-w-[16rem] px-3 py-3 text-slate-700">
                    {pick(locale, i.expectedActionEn, i.expectedActionZh)}
                    <div className="mt-1 font-mono text-xs text-slate-400">{i.objectiveKeys.split(",").join(" · ")}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-lg font-semibold">{t("personasTitle")}</h2>
      <ul className="mt-2 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {scenario.personas.map((p) => (
          <li key={p.id} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {pick(locale, p.nameEn, p.nameZh)} {p.verified && <span title="verified" className="text-sky-600">✔</span>}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{t(`kinds.${p.kind}`)}</span>
            </div>
            <div className="text-xs text-slate-500">{p.handle} · {t("followers", { count: p.followers })}</div>
            <p className="mt-2">{pick(locale, p.bioEn, p.bioZh)}</p>
            <p className="mt-2 text-xs text-slate-500">{p.behaviorNotes}</p>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
