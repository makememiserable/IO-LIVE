"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { login } from "@/app/actions/auth";

export function LoginForm() {
  const t = useTranslations("login");
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">{t("title")}</h2>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">{t("username")}</span>
        <input key={state?.username ?? ""} defaultValue={state?.username} name="username" autoComplete="username" required className="w-full rounded border border-slate-300 px-3 py-2" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">{t("password")}</span>
        <input name="password" type="password" autoFocus={!!state?.error} autoComplete="current-password" required className="w-full rounded border border-slate-300 px-3 py-2" />
      </label>
      {state?.error && <p role="alert" className="text-sm text-red-700">{t("invalid")}</p>}
      <button disabled={pending} className="w-full rounded bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-700 disabled:opacity-60">
        {t("submit")}
      </button>
    </form>
  );
}
