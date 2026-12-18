import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { getExerciseState } from "@/lib/feed";
import { getMediaState } from "@/lib/media";
import { claudeConfigured } from "@/lib/claude";
import { AppShell } from "@/components/AppShell";
import { Console } from "@/components/console/Console";
import { parseDisinfo } from "@/lib/exercise";

export default async function ExerciseConsolePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("CONTROLLER", "ADMIN");
  const { id } = await params;
  const ex = await db.exercise.findUnique({
    where: { id },
    include: { scenario: { include: { injects: { orderBy: { offsetMin: "asc" } }, personas: { orderBy: [{ kind: "asc" }, { key: "asc" }] } } } },
  });
  if (!ex) notFound();
  const [initial, initialMedia] = await Promise.all([getExerciseState(id, session), getMediaState(id, session)]);
  if (!initial) notFound();
  const injects = ex.scenario.injects.map((i) => ({
    id: i.id, serial: i.serial, offsetMin: i.offsetMin, phase: i.phase, channel: i.channel, personaKey: i.personaKey,
    subjectEn: i.subjectEn, subjectZh: i.subjectZh, contentEn: i.contentEn, contentZh: i.contentZh,
    expectedActionEn: i.expectedActionEn, expectedActionZh: i.expectedActionZh, controllerNotes: i.controllerNotes,
    disinfo: parseDisinfo(i.disinfoJson), mediaCount: (JSON.parse(i.mediaJson || "[]") as string[]).length,
  }));
  const personas = ex.scenario.personas.map((p) => ({ id: p.id, key: p.key, handle: p.handle, nameEn: p.nameEn, nameZh: p.nameZh, kind: p.kind, primaryLang: p.primaryLang }));
  return (
    <AppShell session={session} path={`/control/exercises/${id}`} wide>
      <div className="flex-1 bg-slate-50">
        <Console initial={initial} initialMedia={initialMedia} injects={injects} personas={personas} claudeOn={claudeConfigured()} />
      </div>
    </AppShell>
  );
}
