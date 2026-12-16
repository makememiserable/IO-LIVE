import { getLocale, getTranslations } from "next-intl/server";
import { setLocale } from "@/app/actions/auth";
import { LOCALES } from "@/lib/constants";

const LABEL: Record<string, string> = { en: "English", "zh-TW": "繁體中文" };

export async function LanguageSwitch({ returnTo }: { returnTo: string }) {
  const locale = await getLocale();
  const t = await getTranslations("common");
  return (
    <form action={setLocale} className="flex items-center gap-1" aria-label={t("language")}>
      <input type="hidden" name="returnTo" value={returnTo} />
      {LOCALES.map((l) => (
        <button
          key={l}
          name="locale"
          value={l}
          aria-pressed={l === locale}
          className={`rounded px-2 py-1 text-xs ${l === locale ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-200"}`}
        >
          {LABEL[l]}
        </button>
      ))}
    </form>
  );
}
