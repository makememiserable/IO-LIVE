import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/constants";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const s = await getSession();
  if (s) redirect(ROLE_HOME[s.role]);
  const t = await getTranslations("common");
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="font-mono text-3xl font-bold">{t("appName")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("appTagline")}</p>
        </div>
        <LoginForm />
        <div className="mt-4 flex justify-center">
          <LanguageSwitch returnTo="/login" />
        </div>
      </div>
    </main>
  );
}
