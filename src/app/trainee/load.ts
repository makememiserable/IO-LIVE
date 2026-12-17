import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { activeExerciseFor } from "@/lib/exercise";
import { getExerciseState } from "@/lib/feed";
import { getMediaState } from "@/lib/media";

/** Loads what every trainee exercise page needs, or sends them back to the dashboard. */
export async function loadTraineeExercise() {
  const session = await requireRole("TRAINEE");
  const ex = await activeExerciseFor(session.uid);
  if (!ex) redirect("/trainee");
  const [initial, media] = await Promise.all([getExerciseState(ex.id, session), getMediaState(ex.id, session)]);
  if (!initial) redirect("/trainee");
  return { session, ex, initial, media };
}
