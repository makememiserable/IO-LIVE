import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n-helpers";
import { AppShell } from "@/components/AppShell";

export default async function ControlHome() {
  const session = await requireRole("CONTROLLER", "ADMIN");
  const [t, locale] = await Promise.all([getTranslations("control"), getLocale()]);
  const scenarios = await db.scenario.findMany({
    orderBy: { titleEn: "asc" },
    include: { _count: { select: { injects: true, personas: true } } },
  });

  return (
    <AppShell session={session} path="/control">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 text-slate-600">{t("intro")}</p>
      <h2 className="mt-6 text-sm font-semibold">{t("scenarios")}</h2>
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
