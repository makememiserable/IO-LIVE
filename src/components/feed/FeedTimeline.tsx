"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ExerciseState, FeedAuthor, FeedPost } from "@/lib/feed";
import { createTeamPost, toggleLike } from "@/app/actions/feed";
import { Composer, type ComposeMode } from "./Composer";
import { PostCard, type PostHandlers } from "./PostCard";

export function teamAuthor(state: ExerciseState): FeedAuthor {
  const { team } = state.exercise;
  return { type: "team", name: team.name, nameZh: team.nameZh, handle: team.handle, verified: true, kind: "TEAM" };
}

/**
 * The X-style timeline. "team" mode lets the viewer post, reply, quote, repost and like
 * as the training team's account. "observe" mode (white cell) shows authorship and
 * offers "reply as persona" instead.
 */
export function FeedTimeline({
  state,
  refresh,
  mode,
  onReplyAsPersona,
}: {
  state: ExerciseState;
  refresh: () => Promise<void>;
  mode: "team" | "observe";
  onReplyAsPersona?: (p: FeedPost) => void;
}) {
  const t = useTranslations("feed");
  const [compose, setCompose] = useState<ComposeMode>({ kind: "post" });
  const open = state.exercise.status === "RUNNING" || state.exercise.status === "PAUSED";
  const team = teamAuthor(state);

  const handlers: PostHandlers =
    mode === "team"
      ? {
          onReply: (p) => {
            setCompose({ kind: "reply", post: p });
            window.scrollTo({ top: 0, behavior: "smooth" });
          },
          onQuote: (p) => {
            setCompose({ kind: "quote", post: p });
            window.scrollTo({ top: 0, behavior: "smooth" });
          },
          onRepost: open
            ? async (p) => {
                await createTeamPost({ exerciseId: state.exercise.id, content: "", lang: p.lang === "zh-TW" ? "zh-TW" : "en", repostOfId: p.repostOf && !p.content ? p.repostOf.id : p.id });
                await refresh();
              }
            : undefined,
          onLike: async (p) => {
            await toggleLike(p.id);
            await refresh();
          },
        }
      : {
          onLike: async (p) => {
            await toggleLike(p.id);
            await refresh();
          },
          onReplyAsPersona,
        };

  return (
    <div>
      {mode === "team" && (
        <Composer
          key={compose.kind === "post" ? "post" : `${compose.kind}-${compose.post.id}`}
          exerciseId={state.exercise.id}
          team={team}
          mode={compose}
          disabled={!open}
          onDone={() => {
            setCompose({ kind: "post" });
            void refresh();
          }}
        />
      )}
      {state.posts.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-500">{t("empty")}</p>
      ) : (
        state.posts.map((p) => <PostCard key={p.id} post={p} handlers={handlers} showAuthorship />)
      )}
    </div>
  );
}
