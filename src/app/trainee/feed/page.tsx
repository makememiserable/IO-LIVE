import { AppShell } from "@/components/AppShell";
import { TraineeFeed } from "@/components/feed/TraineeFeed";
import { TraineeShell } from "@/components/trainee/TraineeShell";
import { loadTraineeExercise } from "../load";

export default async function TraineeFeedPage() {
  const { session, ex, initial, media } = await loadTraineeExercise();
  return (
    <AppShell session={session} path="/trainee/feed" wide>
      <TraineeShell exerciseId={ex.id} initial={initial} initialMedia={media} active="feed">
        <TraineeFeed />
      </TraineeShell>
    </AppShell>
  );
}
