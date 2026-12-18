"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DisinfoState } from "@/lib/disinfo";

/** Polls the disinformation tracker (white cell) or the team's monitor (trainees). */
export function useDisinfoState(exerciseId: string, pollMs = 4000, enabled = true) {
  const [state, setState] = useState<DisinfoState | null>(null);
  const inFlight = useRef(false);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(`/api/exercises/${exerciseId}/disinfo`, { cache: "no-store" });
      if (res.ok) setState(await res.json());
    } finally {
      inFlight.current = false;
    }
  }, [exerciseId]);
  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void refresh(), 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, pollMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh, pollMs, enabled]);
  return { state, refresh };
}
