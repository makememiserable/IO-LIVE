import { AppShell } from "@/components/AppShell";
import { TraineeMonitor } from "@/components/disinfo/TraineeMonitor";
import { TraineeShell } from "@/components/trainee/TraineeShell";
import { loadTraineeExercise } from "../load";

export default async function TraineeMonitorPage() {
  const { session, ex, initial, media } = await loadTraineeExercise();
  return (
    <AppShell session={session} path="/trainee/monitor" wide>
      <TraineeShell exerciseId={ex.id} initial={initial} initialMedia={media} active="monitor">
        <TraineeMonitor />
      </TraineeShell>
    </AppShell>
  );
}
