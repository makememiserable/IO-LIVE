import { AppShell } from "@/components/AppShell";
import { TraineeFeed } from "@/components/feed/TraineeFeed";
import { TraineeShell } from "@/components/trainee/TraineeShell";
import { loadTraineeExercise } from "../load";

export default async function TraineeFeedPage({ searchParams }: { searchParams: Promise<{ respond?: string; kind?: string }> }) {
  const { session, ex, initial, media } = await loadTraineeExercise();
  const sp = await searchParams;
  const respond = sp.respond ? { postId: sp.respond, kind: sp.kind === "reply" ? ("reply" as const) : ("quote" as const) } : null;
  return (
    <AppShell session={session} path="/trainee/feed" wide>
      <TraineeShell exerciseId={ex.id} initial={initial} initialMedia={media} active="feed">
        <TraineeFeed respond={respond} />
      </TraineeShell>
    </AppShell>
  );
}
