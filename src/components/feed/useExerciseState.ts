"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ExerciseState } from "@/lib/feed";

const POLL_MS = 3000;

/** Polls the exercise state. Polling also triggers timed inject release on the server. */
export function useExerciseState(exerciseId: string, initial: ExerciseState | null = null) {
  const [state, setState] = useState<ExerciseState | null>(initial);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [error, setError] = useState(false);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(`/api/exercises/${exerciseId}/state`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setState(await res.json());
      setFetchedAt(Date.now());
      setError(false);
    } catch {
      setError(true);
    } finally {
      inFlight.current = false;
    }
  }, [exerciseId]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh]);

  return { state, refresh, error, fetchedAt };
}

/** Exercise clock that ticks smoothly between polls. */
export function useLiveClock(state: ExerciseState | null, fetchedAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!state) return 0;
  const { clock, status, speed } = state.exercise;
  return status === "RUNNING" ? clock + ((now - fetchedAt) / 60000) * speed : clock;
}
