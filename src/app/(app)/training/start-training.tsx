"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarPlus, ChevronRight, CloudOff, Dumbbell, Moon, Pencil, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { createWorkout, planInputs, elapsedSeconds, type ActiveWorkout } from "@/lib/workout/active";
import { activeWorkoutSnapshot, saveActiveWorkout, subscribeActiveWorkout } from "@/lib/workout/storage";
import { plannedFor } from "@/lib/schedule";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { OfflineBanner } from "@/components/layout/sync-indicator";
import { useConfirm } from "@/components/ui/confirm";
import { planColor, muscleLabel } from "@/lib/constants";
import { addDays, cn, fmtClock, fmtDate, fmtDuration, fmtRelativeDay, startOfWeek, todayISO } from "@/lib/utils";

/** Heute geplant, letzte Trainings, Trainings dieser Woche – nur online. */
async function loadExtras() {
  const today = todayISO();
  const [events, schedule, recent, week] = await Promise.all([
    api.listCalendarEvents(today, today),
    api.getWeeklySchedule(),
    api.listSessions({ limit: 3 }),
    api.listSessions({ from: startOfWeek(new Date()).toISOString(), to: addDays(startOfWeek(new Date()), 7).toISOString() }),
  ]);
  return { today: plannedFor(today, events, schedule, today), recent, weekCount: week.length };
}

/**
 * Startseite der App: Training anlegen, starten, fortsetzen.
 * Alles Wichtige ist hier mit einem Tipp erreichbar.
 */
export function StartTraining() {
  const router = useRouter();
  const params = useSearchParams();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useAsync(api.loadTrainingBundle, []);
  const extras = useAsync(() => loadExtras().catch(() => null), []);
  useOnSynced(extras.reload);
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
      exercises: plan ? planInputs(plan.plan_exercises, data.bundle.machineNotes) : [],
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

  // Direktstart über ?plan=… (z. B. aus dem Kalender)
  const planParam = params.get("plan");
  useEffect(() => {
    if (!data || !planParam || autoStarted.current) return;
    autoStarted.current = true;
    const plan = data.bundle.plans.find((p) => p.id === planParam);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliger Autostart aus URL-Parameter
    if (plan && !active) start(plan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, planParam]);

  const todayItem = extras.data?.today[0] ?? null;
  const todayPlan = todayItem?.type === "training" ? (data?.bundle.plans.find((p) => p.id === todayItem.planId) ?? null) : null;

  return (
    <div className="space-y-6">
      <OfflineBanner />
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Training</h1>
          {extras.data && (
            <p className="mt-1 text-[15px] text-muted">
              Diese Woche: <span className="font-semibold text-fg">{extras.data.weekCount}</span> {extras.data.weekCount === 1 ? "Training" : "Trainings"}
            </p>
          )}
        </div>
      </header>

      {data?.fromCache && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          <CloudOff className="h-4 w-4 shrink-0" /> Offline: Trainings vom {fmtDate(new Date(data.bundle.savedAt))}. Wird später synchronisiert.
        </div>
      )}

      {/* Laufendes Training hat Vorrang */}
      {active ? (
        <Card className="border-accent/40 p-5 shadow-glow">
          <p className="text-sm font-semibold text-accent">{active.pausedAt ? "Pausiert" : "Läuft gerade"}</p>
          <h2 className="mt-1 truncate text-2xl font-bold">{active.name}</h2>
          <p className="text-[15px] text-muted">
            {fmtClock(elapsedSeconds(active))} · {active.exercises.length} Übungen
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/training/live" className="flex-1">
              <Button size="lg" className="w-full">
                <RotateCcw className="h-5 w-5" /> Weitermachen
              </Button>
            </Link>
            <Button
              size="lg"
              variant="secondary"
              aria-label="Training verwerfen"
              onClick={async () => {
                if (await confirm({ title: "Training verwerfen?", message: "Alle Eingaben dieses Trainings gehen verloren.", confirmLabel: "Verwerfen", danger: true })) saveActiveWorkout(null);
              }}
            >
              <Trash2 className="h-5 w-5" />
            </Button>
          </div>
        </Card>
      ) : todayPlan ? (
        <button
          type="button"
          onClick={() => startChecked(todayPlan)}
          disabled={starting !== null}
          className="flex w-full items-center justify-between gap-4 rounded-[var(--radius-card)] bg-accent p-5 text-left text-accent-fg shadow-glow transition active:scale-[0.98]"
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold opacity-70">Heute laut Kalender</span>
            <span className="block truncate text-2xl font-bold">{todayPlan.name} starten</span>
          </span>
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-accent-fg/10">
            <Play className="h-7 w-7 fill-current" />
          </span>
        </button>
      ) : todayItem?.type === "ruhetag" ? (
        <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line/70 bg-surface px-5 py-4 text-[15px] text-muted">
          <Moon className="h-5 w-5 text-sky-300" /> Heute ist Ruhetag. Du kannst trotzdem unten ein Training starten.
        </div>
      ) : null}

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}

      {data && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Meine Trainings</h2>
            {data.bundle.plans.length > 0 && (
              <Link href="/plaene/neu?von=training" className="inline-flex items-center gap-1 text-[15px] font-semibold text-accent">
                <Plus className="h-4 w-4" /> Neues
              </Link>
            )}
          </div>

          {data.bundle.plans.length === 0 ? (
            <Card className="p-6 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent">
                <Dumbbell className="h-7 w-7" />
              </span>
              <h3 className="mt-4 text-xl font-bold">Leg dein erstes Training an</h3>
              <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted">
                Z. B. „Push“ mit Bankdrücken, Schulterdrücken und Dips. Beim Training siehst du bei jeder Übung, was du letztes Mal hattest, und trägst ein, was du heute schaffst.
              </p>
              <Link href="/plaene/neu?von=training" className="mt-5 block">
                <Button size="lg" className="w-full">
                  <Plus className="h-5 w-5" /> Training anlegen
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="space-y-2">
              {data.bundle.plans.map((p) => {
                const c = planColor(p.color);
                const empty = p.plan_exercises.length === 0;
                return (
                  <div key={p.id} className="flex gap-2">
                    <button
                      type="button"
                      disabled={starting !== null || empty}
                      onClick={() => startChecked(p)}
                      className="flex min-w-0 flex-1 items-center gap-4 rounded-[var(--radius-card)] border border-line/70 bg-surface p-4 text-left transition hover:border-line active:scale-[0.99] disabled:opacity-60"
                    >
                      <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", c.soft)}>
                        <Play className={cn("h-5 w-5 fill-current", c.text)} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-semibold">{p.name}</span>
                        <span className="block truncate text-sm text-muted">
                          {empty ? "Noch keine Übungen – zum Bearbeiten ✎ tippen" : `${p.plan_exercises.length} Übungen${p.muscle_groups.length ? ` · ${p.muscle_groups.slice(0, 3).map(muscleLabel).join(", ")}` : ""}`}
                        </span>
                      </span>
                      {starting === p.id && <span className="text-sm text-accent">Startet …</span>}
                    </button>
                    <Link
                      href={`/plaene/${p.id}/bearbeiten`}
                      className="grid w-14 shrink-0 place-items-center rounded-[var(--radius-card)] border border-line/70 bg-surface text-muted hover:text-fg"
                      aria-label={`${p.name} bearbeiten`}
                    >
                      <Pencil className="h-5 w-5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => startChecked(null)}
              disabled={starting !== null}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-[15px] font-semibold text-muted transition hover:border-accent/40 hover:text-fg"
            >
              <Plus className="h-5 w-5 text-accent" /> Ohne Plan
            </button>
            <Link href="/training/nachtragen" className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-[15px] font-semibold text-muted transition hover:border-accent/40 hover:text-fg">
              <CalendarPlus className="h-5 w-5 text-accent" /> Nachtragen
            </Link>
          </div>
        </section>
      )}

      {extras.data && extras.data.recent.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Zuletzt trainiert</h2>
            <Link href="/verlauf" className="text-[15px] font-semibold text-accent">
              Alle
            </Link>
          </div>
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface">
            {extras.data.recent.map((s, i) => (
              <Link key={s.id} href={`/verlauf/${s.id}`} className={cn("flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2", i > 0 && "border-t border-line/60")}>
                <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", planColor(s.plan?.color).dot)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.name}</span>
                  <span className="block text-sm text-muted">
                    {fmtRelativeDay(s.started_at)} · {fmtDuration(s.duration_seconds)} · {s.workout_exercises.length} Übungen
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-subtle" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
