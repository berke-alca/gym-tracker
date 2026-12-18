"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createOutbox, type FlushReport, type SaveResult } from "@/lib/offline/outbox";
import { idbOutboxStorage } from "@/lib/offline/store";
import { saveWorkout } from "@/lib/api";
import type { WorkoutPayload } from "@/lib/workout/active";
import { useToast } from "@/components/ui/toast";
import { RECORD_TYPES, type RecordType } from "@/lib/constants";
import { fmtNum } from "@/lib/utils";

interface SyncState {
  pending: number;
  syncing: boolean;
  lastError: string | null;
  /** Training sicher ablegen und sofort zu senden versuchen. */
  submit: (payload: WorkoutPayload) => Promise<{ synced: boolean; result?: SaveResult }>;
  syncNow: () => Promise<FlushReport>;
}

const SyncContext = createContext<SyncState | null>(null);

export const SYNC_EVENT = "gt:synced";

export function announceRecords(toast: ReturnType<typeof useToast>, result?: SaveResult) {
  // Pro Übung nur eine Meldung – die aussagekräftigste Rekordart gewinnt.
  const priority: RecordType[] = ["max_gewicht", "geschaetztes_1rm", "max_wiederholungen"];
  const best = new Map<string, NonNullable<SaveResult["new_records"]>[number]>();
  for (const r of result?.new_records ?? []) {
    const rank = priority.indexOf(r.record_type as RecordType);
    if (rank < 0) continue;
    const prev = best.get(r.exercise_id);
    if (!prev || rank < priority.indexOf(prev.record_type as RecordType)) best.set(r.exercise_id, r);
  }
  for (const r of best.values()) {
    const label = RECORD_TYPES[r.record_type as RecordType];
    const detail = r.record_type === "max_wiederholungen" ? `${fmtNum(r.value, 0)} Wdh.` : `${fmtNum(r.value, 2)} kg`;
    toast.record(`Neuer Rekord: ${r.exercise_name}`, `${label}: ${detail}`);
  }
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const outbox = useMemo(() => createOutbox(idbOutboxStorage, saveWorkout), []);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });

  const refreshCount = useCallback(async () => {
    setPending((await outbox.pending()).length);
  }, [outbox]);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    try {
      const report = await outbox.flush();
      if (report.synced.length) {
        window.dispatchEvent(new Event(SYNC_EVENT));
      }
      const hardFail = report.failed.find((f) => !f.retryable);
      setLastError(hardFail ? hardFail.error : null);
      return report;
    } finally {
      setPending((await outbox.pending()).length);
      setSyncing(false);
    }
  }, [outbox]);

  const submit = useCallback(
    async (payload: WorkoutPayload) => {
      await outbox.enqueue(payload);
      await refreshCount();
      const report = await syncNow();
      const mine = report.synced.find((s) => s.item.id === payload.id);
      // Andere, nachträglich synchronisierte Trainings auch melden
      for (const s of report.synced) if (s.item.id !== payload.id) announceRecords(toastRef.current, s.result);
      return mine ? { synced: true, result: mine.result } : { synced: false };
    },
    [outbox, refreshCount, syncNow],
  );

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (cancelled || !navigator.onLine) return;
      const before = (await outbox.pending()).length;
      if (before === 0) return;
      const report = await syncNow();
      if (report.synced.length) {
        toastRef.current.success(
          report.synced.length === 1 ? "Training synchronisiert" : `${report.synced.length} Trainings synchronisiert`,
          "Deine offline gespeicherten Daten sind jetzt in der Cloud.",
        );
        report.synced.forEach((s) => announceRecords(toastRef.current, s.result));
      }
    };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Abgleich mit IndexedDB-Outbox
    void refreshCount().then(run);
    const onVisible = () => document.visibilityState === "visible" && void run();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(run, 30_000);
    return () => {
      cancelled = true;
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, [outbox, refreshCount, syncNow]);

  return <SyncContext.Provider value={{ pending, syncing, lastError, submit, syncNow }}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncState {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync muss innerhalb von SyncProvider verwendet werden");
  return ctx;
}

/** Lädt Daten neu, sobald ein Hintergrund-Sync abgeschlossen wurde. */
export function useOnSynced(cb: () => void) {
  const ref = useRef(cb);
  useEffect(() => {
    ref.current = cb;
  });
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener(SYNC_EVENT, h);
    return () => window.removeEventListener(SYNC_EVENT, h);
  }, []);
}
