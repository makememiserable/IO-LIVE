"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaState } from "@/lib/media";

export function useMediaState(exerciseId: string, initial: MediaState | null = null, pollMs = 3000) {
  const [state, setState] = useState<MediaState | null>(initial);
  const inFlight = useRef(false);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(`/api/exercises/${exerciseId}/media`, { cache: "no-store" });
      if (res.ok) setState(await res.json());
    } finally {
      inFlight.current = false;
    }
  }, [exerciseId]);
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, pollMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh, pollMs]);
  return { state, refresh };
}
