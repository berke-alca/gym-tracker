"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarPlus, ChevronRight, CloudOff, Dumbbell, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { createWorkout, elapsedSeconds, type ActiveWorkout } from "@/lib/workout/active";
import { activeWorkoutSnapshot, saveActiveWorkout, subscribeActiveWorkout } from "@/lib/workout/storage";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { useConfirm } from "@/components/ui/confirm";
import { planColor, muscleLabel } from "@/lib/constants";
import { cn, fmtClock, fmtDate } from "@/lib/utils";

export function StartTraining() {
  const router = useRouter();
  const params = useSearchParams();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useAsync(api.loadTrainingBundle, []);
  const raw = useSyncExternalStore(subscribeActiveWorkout, activeWorkoutSnapshot, () => null);
  const active: ActiveWorkout | null = raw ? (JSON.parse(raw) as ActiveWorkout) : null;
  const [starting, setStarting] = useState<string | null>(null);
  const autoStarted = useRef(false);

  function start(plan: api.PlanWithExercises | null) {
    if (!data) return;
    setStarting(plan?.id ?? "frei");
    const w = createWorkout({
      name: plan?.name ?? "Freies Training",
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
    saveActiveWorkout(w);
    router.push("/training/live");
  }

  async function startChecked(plan: api.PlanWithExercises | null) {
    if (active) {
      const ok = await confirm({ title: "Laufendes Training ersetzen?", message: `„${active.name}“ läuft noch. Wenn du ein neues Training startest, wird es verworfen.`, confirmLabel: "Neu starten", danger: true });
      if (!ok) return;
    }
    start(plan);
  }

  // Direktstart über ?plan=… (z. B. aus Dashboard oder Plan-Detail)
  const planParam = params.get("plan");
  useEffect(() => {
    if (!data || !planParam || autoStarted.current) return;
    autoStarted.current = true;
    const plan = data.bundle.plans.find((p) => p.id === planParam);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliger Autostart aus URL-Parameter
    if (plan && !active) start(plan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, planParam]);

  return (
    <div className="space-y-5">
      <PageHeader title="Training" subtitle="Wähle einen Plan oder starte frei." />

      {data?.fromCache && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <CloudOff className="h-4 w-4 shrink-0" /> Offline-Modus: Pläne vom {fmtDate(new Date(data.bundle.savedAt))}. Dein Training wird später synchronisiert.
        </div>
      )}

      {active && (
        <Card className="border-accent/30 p-5 shadow-glow">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">{active.pausedAt ? "Pausiert" : "Läuft gerade"}</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-xl font-bold">{active.name}</h2>
              <p className="text-sm text-muted">
                {fmtClock(elapsedSeconds(active))} · {active.exercises.length} Übungen
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Training verwerfen"
                onClick={async () => {
                  if (await confirm({ title: "Training verwerfen?", message: "Alle Eingaben dieses Trainings gehen verloren.", confirmLabel: "Verwerfen", danger: true })) saveActiveWorkout(null);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
              <Link href="/training/live">
                <Button>
                  <RotateCcw className="h-4 w-4" /> Fortsetzen
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      )}

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => startChecked(null)} disabled={starting !== null} className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line/70 bg-surface p-5 text-left transition hover:border-accent/40 active:scale-[0.99]">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-3 text-accent">
                <Plus className="h-6 w-6" />
              </span>
              <span>
                <span className="block font-semibold">Freies Training</span>
                <span className="text-sm text-muted">Übungen spontan hinzufügen</span>
              </span>
            </button>
            <Link href="/training/nachtragen" className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line/70 bg-surface p-5 transition hover:border-accent/40">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-3 text-accent">
                <CalendarPlus className="h-6 w-6" />
              </span>
              <span>
                <span className="block font-semibold">Training nachtragen</span>
                <span className="text-sm text-muted">Vergangenes Training erfassen</span>
              </span>
            </Link>
          </div>

          <h2 className="pt-2 text-xs font-semibold uppercase tracking-wider text-subtle">Deine Pläne</h2>
          {data.bundle.plans.length === 0 ? (
            <EmptyState icon={<Dumbbell className="h-5 w-5" />} title="Noch keine Pläne" text="Erstelle einen Plan, um mit einem Tipp loszulegen." action={<Link href="/plaene/neu" className="text-sm font-semibold text-accent">Plan erstellen</Link>} />
          ) : (
            <div className="space-y-2">
              {data.bundle.plans.map((p) => {
                const c = planColor(p.color);
                const highlighted = p.id === planParam;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={starting !== null || p.plan_exercises.length === 0}
                    onClick={() => startChecked(p)}
                    className={cn(
                      "flex w-full items-center gap-4 rounded-[var(--radius-card)] border bg-surface p-4 text-left transition active:scale-[0.99] disabled:opacity-60",
                      highlighted ? "border-accent/50" : "border-line/70 hover:border-line",
                    )}
                  >
                    <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", c.soft)}>
                      <Play className={cn("h-5 w-5 fill-current", c.text)} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="block truncate text-sm text-muted">
                        {p.plan_exercises.length} Übungen{p.muscle_groups.length ? ` · ${p.muscle_groups.slice(0, 3).map(muscleLabel).join(", ")}` : ""}
                      </span>
                    </span>
                    {starting === p.id ? <span className="text-xs text-accent">Startet …</span> : <ChevronRight className="h-5 w-5 text-subtle" />}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
