import { getTranslations } from "next-intl/server";

export async function ExerciseBanner() {
  const t = await getTranslations("common");
  return (
    <div
      role="note"
      className="sticky top-0 z-50 bg-amber-400 px-4 py-1 text-center text-xs font-bold uppercase tracking-wider text-black"
    >
      {t("exerciseBanner")}
    </div>
  );
}
