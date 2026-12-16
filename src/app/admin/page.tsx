import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n-helpers";
import { AppShell } from "@/components/AppShell";

export default async function AdminHome() {
  const session = await requireRole("ADMIN");
  const [t, tc, locale] = await Promise.all([getTranslations("admin"), getTranslations("common"), getLocale()]);
  const [users, scenarios] = await Promise.all([
    db.user.findMany({ orderBy: [{ role: "asc" }, { username: "asc" }] }),
    db.scenario.findMany({ orderBy: { importedAt: "desc" } }),
  ]);

  return (
    <AppShell session={session} path="/admin">
      <h1 className="text-2xl font-bold">{t("title")}</h1>

      <h2 className="mt-6 text-lg font-semibold">{t("users")}</h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-3 py-2">{t("username")}</th>
              <th className="px-3 py-2">{t("name")}</th>
              <th className="px-3 py-2">{t("roleCol")}</th>
              <th className="px-3 py-2">{t("localeCol")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-200">
                <td className="px-3 py-2 font-mono">{u.username}</td>
                <td className="px-3 py-2">{u.displayName}</td>
                <td className="px-3 py-2">{tc(`role.${u.role as "TRAINEE"}`)}</td>
                <td className="px-3 py-2">{u.locale}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-lg font-semibold">{t("scenarios")}</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {scenarios.map((s) => (
          <li key={s.id}>
            <Link className="text-sky-700 hover:underline" href={`/control/scenarios/${s.slug}`}>{pick(locale, s.titleEn, s.titleZh)}</Link>
            <span className="ml-2 font-mono text-xs text-slate-500">{s.slug} v{s.version}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-500">{t("importHint")}</p>
    </AppShell>
  );
}
