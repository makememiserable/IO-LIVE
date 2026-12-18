"use client";

import { useTranslations } from "next-intl";
import { FeedTimeline } from "./FeedTimeline";
import { useTrainee } from "../trainee/TraineeShell";

export function TraineeFeed({ respond }: { respond?: { postId: string; kind: "reply" | "quote" } | null }) {
  const t = useTranslations("feed");
  const { feed } = useTrainee();
  return (
    <>
      <h1 className="sticky top-6 z-10 border-b border-slate-200 bg-white/90 px-4 py-3 text-xl font-bold backdrop-blur">{t("home")}</h1>
      <FeedTimeline state={feed.state} refresh={feed.refresh} mode="team" respond={respond} />
    </>
  );
}
