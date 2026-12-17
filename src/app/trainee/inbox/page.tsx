import { AppShell } from "@/components/AppShell";
import { Inbox } from "@/components/media/Inbox";
import { TraineeShell } from "@/components/trainee/TraineeShell";
import { loadTraineeExercise } from "../load";

export default async function TraineeInboxPage() {
  const { session, ex, initial, media } = await loadTraineeExercise();
  return (
    <AppShell session={session} path="/trainee/inbox" wide>
      <TraineeShell exerciseId={ex.id} initial={initial} initialMedia={media} active="inbox">
        <Inbox />
      </TraineeShell>
    </AppShell>
  );
}
