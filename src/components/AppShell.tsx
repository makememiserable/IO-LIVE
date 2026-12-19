import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { logout } from "@/app/actions/auth";
import type { Session } from "@/lib/session";
import { LanguageSwitch } from "./LanguageSwitch";

export async function AppShell({ session, path, children, wide = false }: { session: Session; path: string; children: React.ReactNode; wide?: boolean }) {
  const t = await getTranslations("common");
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className={`mx-auto flex ${wide ? "max-w-7xl" : "max-w-6xl"} items-center justify-between gap-4 px-4 py-3`}>
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-mono text-lg font-bold tracking-tight">{t("appName")}</span>
            <span className="hidden text-sm text-slate-500 sm:inline">{t("appTagline")}</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <LanguageSwitch returnTo={path} />
            <span className="hidden text-right leading-tight md:block">
              <span className="block font-medium">{session.name}</span>
              <span className="block text-xs text-slate-500">{t(`role.${session.role}`)}</span>
            </span>
            <form action={logout}>
              <button className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">{t("signOut")}</button>
            </form>
          </div>
        </div>
      </header>
      {wide ? <main className="flex flex-1 bg-white">{children}</main> : <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>}
    </div>
  );
}
