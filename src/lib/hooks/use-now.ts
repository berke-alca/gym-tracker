"use client";

import { useEffect, useState } from "react";

/** Aktuelle Zeit, die sich im Intervall aktualisiert (für Timer). */
export function useNow(intervalMs = 1000, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    // Sofort aktualisieren, damit ein reaktivierter Timer keinen alten Wert zeigt.
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [intervalMs, active]);
  return now;
}
