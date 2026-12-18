"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, CloudOff, Pause, Play, Timer } from "lucide-react";
import Link from "next/link";
import * as api from "@/lib/api";
import { cacheGet } from "@/lib/offline/store";
import { completedSetCount, elapsedSeconds, toPayload, totalSetCount, workoutReducer, type ActiveWorkout, type WorkoutAction } from "@/lib/workout/active";
import { loadActiveWorkout, saveActiveWorkout } from "@/lib/workout/storage";
import { useNow } from "@/lib/hooks/use-now";
import { useOnline } from "@/lib/hooks/use-online";
import { useSync, announceRecords } from "@/components/providers/sync-provider";
import { WorkoutEditor } from "@/components/workout/workout-editor";
import { RestTimerBar } from "@/components/workout/rest-timer";
import { FinishSheet } from "@/components/workout/finish-sheet";
import { ProgressBar, PageLoader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { cn, errorMessage, fmtClock } from "@/lib/utils";
import { useRestAlarm } from "@/lib/hooks/use-rest-alarm";
import { clearRestAlarm, pushEnabled } from "@/lib/push";

/** Bildschirm während des Trainings anlassen (Wake Lock API). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        /* nicht unterstützt / abgelehnt */
      }
    };
    void request();
    const onVis = () => document.visibilityState === "visible" && void request();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

export default function LiveWorkoutPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const online = useOnline();
  const { submit } = useSync();
  const [workout, setWorkout] = useState<ActiveWorkout | null | undefined>(undefined);
  const [bundle, setBundle] = useState<api.TrainingBundle | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef(false);

  // Laden aus localStorage (überlebt Reload/Absturz)
  useEffect(() => {
    const w = loadActiveWorkout();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Zustand stammt aus localStorage (erst im Browser verfügbar)
    setWorkout(w);
    if (!w) router.replace("/training");
    // Übungsliste für "Übung hinzufügen" (auch offline aus dem Cache)
    api
      .loadTrainingBundle()
      .then(({ bundle }) => setBundle(bundle))
      .catch(async () => setBundle((await cacheGet<api.TrainingBundle>("cache:bundle")) ?? null));
  }, [router]);

  // Jede Änderung sofort lokal sichern
  useEffect(() => {
    if (workout && !savedRef.current) saveActiveWorkout(workout);
  }, [workout]);

  const dispatch = useCallback((a: WorkoutAction) => {
    setWorkout((w) => (w ? workoutReducer(w, a) : w));
  }, []);

  useWakeLock(!!workout && !workout.pausedAt);
  useRestAlarm(workout?.rest ?? null, !!workout?.pausedAt);
  const now = useNow(1000, !!workout && !workout.pausedAt);

  if (workout === undefined) return <PageLoader rows={3} />;
  if (!workout) return null;

  const done = completedSetCount(workout);
  const total = totalSetCount(workout);
  const paused = !!workout.pausedAt;

  async function save(notes: string) {
    if (!workout) return;
    setSaving(true);
    const final = workoutReducer(workout, { type: "setNotes", notes });
    const payload = toPayload(final);
    if (workout.rest && pushEnabled()) clearRestAlarm().catch(() => undefined);
    try {
      // 1. sicher in die Outbox, 2. senden – erst danach lokales Training löschen
      const res = await submit(payload);
      savedRef.current = true;
      saveActiveWorkout(null);
      if (res.synced) {
        toast.success("Training gespeichert", "Stark! Weiter so 💪");
        announceRecords(toast, res.result);
        router.replace(`/verlauf/${payload.id}`);
      } else {
        toast.info("Offline gespeichert", "Dein Training wird automatisch synchronisiert, sobald du wieder online bist.");
        router.replace("/");
      }
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
      setSaving(false);
    }
  }

  async function discard() {
    const ok = await confirm({ title: "Training verwerfen?", message: "Alle Eingaben dieses Trainings gehen unwiderruflich verloren.", confirmLabel: "Verwerfen", danger: true });
    if (!ok) return;
    if (workout?.rest && pushEnabled()) clearRestAlarm().catch(() => undefined);
    savedRef.current = true;
    saveActiveWorkout(null);
    setFinishOpen(false);
    router.replace("/training");
  }

  return (
    <div className={cn("space-y-4", workout.rest && "pb-44")}>
      {/* Kopfzeile */}
      <div className="sticky top-0 z-30 -mx-4 border-b border-line/70 bg-bg/90 px-4 pb-3 pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-xl md:-mx-8 md:px-8">
        <div className="flex items-center justify-between gap-2">
          <Link href="/training" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-surface-2" aria-label="Zurück (Training läuft weiter)">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <input
              value={workout.name}
              onChange={(e) => dispatch({ type: "setName", name: e.target.value })}
              maxLength={100}
              aria-label="Name des Trainings"
              className="w-full truncate bg-transparent text-center text-sm font-semibold text-muted focus:text-fg focus:outline-none"
            />
            <p className={cn("font-mono text-2xl font-bold tabular-nums leading-tight", paused && "text-amber-300")}>{fmtClock(elapsedSeconds(workout, now))}</p>
          </div>
          <Button variant="primary" size="sm" onClick={() => setFinishOpen(true)}>
            Beenden
          </Button>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => dispatch({ type: paused ? "resume" : "pause" })}
            className={cn("flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold", paused ? "bg-amber-400/15 text-amber-300" : "bg-surface-2 text-muted")}
          >
            {paused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? "Fortsetzen" : "Pausieren"}
          </button>
          <ProgressBar value={total ? (done / total) * 100 : 0} className="flex-1" />
          <span className="text-xs tabular-nums text-muted">
            {done}/{total}
          </span>
          {!workout.rest && (
            <button type="button" onClick={() => dispatch({ type: "startRest", seconds: bundle?.profile?.default_rest_seconds ?? 90, label: "Manuelle Pause" })} className="grid h-8 w-8 place-items-center rounded-xl bg-surface-2 text-muted" aria-label="Pausentimer starten">
              <Timer className="h-4 w-4" />
            </button>
          )}
        </div>
        {!online && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300">
            <CloudOff className="h-3.5 w-3.5" /> Offline – alles wird lokal gesichert.
          </p>
        )}
      </div>

      {paused && (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-center text-sm text-amber-200">
          Training pausiert – die Zeit läuft nicht weiter.{" "}
          <button type="button" className="font-semibold underline" onClick={() => dispatch({ type: "resume" })}>
            Fortsetzen
          </button>
        </div>
      )}

      <WorkoutEditor workout={workout} dispatch={dispatch} exercises={bundle?.exercises ?? []} online={online} defaultRest={bundle?.profile?.default_rest_seconds ?? 90} machineNotes={bundle?.machineNotes} />

      <Button size="lg" className="w-full" onClick={() => setFinishOpen(true)}>
        Training beenden
      </Button>

      {workout.rest && <RestTimerBar rest={workout.rest} paused={paused} dispatch={dispatch} />}
      {finishOpen && <FinishSheet open={finishOpen} onClose={() => setFinishOpen(false)} workout={workout} onSave={save} onDiscard={discard} saving={saving} />}
    </div>
  );
}
