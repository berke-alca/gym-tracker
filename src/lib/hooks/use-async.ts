"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/utils";

/**
 * Kleiner Daten-Hook: lädt asynchron, liefert Lade-/Fehlerzustand und
 * eine reload-Funktion. Veraltete Antworten werden verworfen.
 *
 * `deps` bestimmt, wann neu geladen wird (z. B. eine ID aus der URL);
 * es werden nur primitive Werte erwartet.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: readonly unknown[] = []) {
  const key = JSON.stringify(deps);
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const callId = useRef(0);
  const fnRef = useRef(fn);

  useEffect(() => {
    fnRef.current = fn;
  });

  const run = useCallback(async () => {
    const id = ++callId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      if (id === callId.current) setData(result);
    } catch (e) {
      if (id === callId.current) setError(errorMessage(e));
    } finally {
      if (id === callId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Laden ist eine Synchronisation mit einem externen System (Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void run();
  }, [run, key]);

  return { data, error, loading, reload: run, setData };
}
