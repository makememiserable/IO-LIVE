import { AppShell } from "@/components/AppShell";
import { PressRoom } from "@/components/media/PressRoom";
import { TraineeShell } from "@/components/trainee/TraineeShell";
import { loadTraineeExercise } from "../load";

export default async function TraineePressRoomPage() {
  const { session, ex, initial, media } = await loadTraineeExercise();
  return (
    <AppShell session={session} path="/trainee/press" wide>
      <TraineeShell exerciseId={ex.id} initial={initial} initialMedia={media} active="press">
        <PressRoom />
      </TraineeShell>
    </AppShell>
  );
}
