import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildAar } from "@/lib/aar";
import { AppShell } from "@/components/AppShell";
import { TraineeDebrief } from "@/components/aar/TraineeDebrief";

/** After ENDEX, once the white cell opens it: the truth behind each false post and how the team did. */
export default async function DebriefPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const session = await requireRole("TRAINEE");
  const { id } = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("aar"), getLocale()]);
  const list = await db.exercise.findMany({
    where: { status: "ENDED", debriefOpen: true, participants: { some: { userId: session.uid } } },
    orderBy: { endedAt: "desc" },
    take: 20,
    include: { scenario: { select: { titleEn: true, titleZh: true } } },
  });
  const chosen = list.find((e) => e.id === id) ?? list[0];
  const data = chosen ? await buildAar(chosen.id) : null;
  return (
    <AppShell session={session} path="/trainee/debrief">
      <h1 className="text-2xl font-bold">{t("debriefPageTitle")}</h1>
      <p className="mt-1 max-w-3xl text-slate-600">{t("debriefPageIntro")}</p>
      {list.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {list.map((e) => (
            <Link key={e.id} href={`/trainee/debrief?id=${e.id}`} className={`rounded-full border px-3 py-1 ${e.id === chosen?.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}>
              {e.name} · {locale === "zh-TW" ? e.scenario.titleZh : e.scenario.titleEn}
            </Link>
          ))}
        </div>
      )}
      {data ? <TraineeDebrief data={{ name: data.exercise.name, sustain: data.exercise.sustain, improve: data.exercise.improve, metrics: data.metrics, disinfo: data.disinfo }} /> : <p className="mt-6 rounded border border-dashed border-slate-300 bg-white p-6 text-slate-600">{t("debriefNone")}</p>}
    </AppShell>
  );
}
