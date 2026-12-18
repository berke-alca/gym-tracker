"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnline } from "@/lib/hooks/use-online";
import { createWorkout, completedSetCount, toPayload, workoutReducer, type ActiveWorkout, type WorkoutAction } from "@/lib/workout/active";
import { useSync, announceRecords } from "@/components/providers/sync-provider";
import { WorkoutEditor } from "@/components/workout/workout-editor";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { errorMessage, todayISO } from "@/lib/utils";

const DRAFT_KEY = "gt.manualDraft.v1";

/** Vergangenes Training nachträglich erfassen (z. B. vergessen zu tracken). */
export default function LogPastWorkoutPage() {
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const { submit } = useSync();
  const { data, error, reload } = useAsync(api.loadTrainingBundle, []);
  const [date, setDate] = useState(() => {
    if (typeof window === "undefined") return todayISO();
    return new URLSearchParams(window.location.search).get("datum") ?? todayISO();
  });
  const [time, setTime] = useState("18:00");
  const [minutes, setMinutes] = useState(60);
  const [planId, setPlanId] = useState("");
  const [workout, setWorkout] = useState<ActiveWorkout | null>(null);
  const [saving, setSaving] = useState(false);

  // Entwurf in sessionStorage halten (Reload-sicher)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Entwurf stammt aus sessionStorage (erst im Browser verfügbar)
      if (raw) setWorkout(JSON.parse(raw));
    } catch {
      /* ignorieren */
    }
  }, []);
  useEffect(() => {
    try {
      if (workout) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(workout));
    } catch {
      /* ignorieren */
    }
  }, [workout]);

  const dispatch = useCallback((a: WorkoutAction) => setWorkout((w) => (w ? workoutReducer(w, a) : w)), []);

  function begin() {
    if (!data) return;
    const plan = data.bundle.plans.find((p) => p.id === planId) ?? null;
    const w = createWorkout({
      name: plan?.name ?? "Training",
      planId: plan?.id ?? null,
      exercises:
        plan?.plan_exercises.map((pe) => ({
          exerciseId: pe.exercise_id,
          name: pe.exercise.name,
          primaryMuscle: pe.exercise.primary_muscle,
          targetSets: pe.target_sets,
          targetReps: pe.target_reps,
          targetWeight: pe.target_weight,
          restSeconds: pe.rest_seconds,
        })) ?? [],
      last: data.bundle.lastPerformance,
    });
    setWorkout(w);
  }

  async function save() {
    if (!workout) return;
    const [y, m, d] = date.split("-").map(Number);
    const [hh, mm] = time.split(":").map(Number);
    const started = new Date(y, m - 1, d, hh || 0, mm || 0).getTime();
    if (started > Date.now()) return toast.error("Datum liegt in der Zukunft", "Geplante Trainings trägst du im Kalender ein.");
    if (completedSetCount(workout) === 0) return toast.error("Keine Sätze abgehakt", "Hake die absolvierten Sätze ab.");
    setSaving(true);
    try {
      const final = workoutReducer(workout, { type: "setManual", startedAt: started, durationSeconds: Math.max(1, minutes) * 60 });
      const payload = toPayload(final);
      const res = await submit(payload);
      sessionStorage.removeItem(DRAFT_KEY);
      if (res.synced) {
        toast.success("Training nachgetragen");
        announceRecords(toast, res.result);
        router.replace(`/verlauf/${payload.id}`);
      } else {
        toast.info("Offline gespeichert", "Wird synchronisiert, sobald du online bist.");
        router.replace("/verlauf");
      }
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Training nachtragen" back="/training" />
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <PageLoader rows={2} />}
      {data && (
        <Card className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Input label="Datum" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
            <Input label="Uhrzeit" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            <Input label="Dauer" type="number" inputMode="numeric" min={1} max={600} suffix="Min." value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="col-span-2 sm:col-span-1" />
          </div>
          {!workout ? (
            <>
              <Select label="Trainingsplan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
                <option value="">Ohne Plan (Übungen selbst wählen)</option>
                {data.bundle.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Button size="lg" className="w-full" onClick={begin}>
                Weiter zu den Übungen
              </Button>
            </>
          ) : (
            <Input label="Name" value={workout.name} maxLength={100} onChange={(e) => dispatch({ type: "setName", name: e.target.value })} />
          )}
        </Card>
      )}
      {workout && data && (
        <>
          <p className="text-sm text-muted">Trage Gewicht und Wiederholungen ein und hake die absolvierten Sätze ab.</p>
          <WorkoutEditor workout={workout} dispatch={dispatch} exercises={data.bundle.exercises} online={online} defaultRest={90} />
          <Textarea label="Notizen" value={workout.notes} maxLength={2000} onChange={(e) => dispatch({ type: "setNotes", notes: e.target.value })} />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                sessionStorage.removeItem(DRAFT_KEY);
                setWorkout(null);
              }}
            >
              Verwerfen
            </Button>
            <Button size="lg" className="flex-1" loading={saving} onClick={save}>
              Training speichern
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
