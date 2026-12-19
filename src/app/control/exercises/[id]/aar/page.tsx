import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { buildAar } from "@/lib/aar";
import { AppShell } from "@/components/AppShell";
import { AarReport } from "@/components/aar/AarReport";

export default async function AarPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("CONTROLLER", "ADMIN");
  const { id } = await params;
  const data = await buildAar(id);
  if (!data) notFound();
  return (
    <AppShell session={session} path={`/control/exercises/${id}/aar`} wide>
      <div className="flex-1 bg-slate-50">
        <AarReport data={data} />
      </div>
    </AppShell>
  );
}
