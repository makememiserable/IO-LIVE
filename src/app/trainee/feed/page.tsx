import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { activeExerciseFor } from "@/lib/exercise";
import { getExerciseState } from "@/lib/feed";
import { AppShell } from "@/components/AppShell";
import { TraineeFeed } from "@/components/feed/TraineeFeed";

export default async function TraineeFeedPage() {
  const session = await requireRole("TRAINEE");
  const ex = await activeExerciseFor(session.uid);
  if (!ex) redirect("/trainee");
  const initial = await getExerciseState(ex.id, session);
  if (!initial) redirect("/trainee");
  return (
    <AppShell session={session} path="/trainee/feed" wide>
      <TraineeFeed exerciseId={ex.id} initial={initial} />
    </AppShell>
  );
}
