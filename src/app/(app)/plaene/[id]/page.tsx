"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CalendarPlus, Copy, History, Pencil, Play, Timer, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { MuscleChip } from "@/components/exercises/muscle-chips";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { equipmentLabel, muscleLabel, planColor } from "@/lib/constants";
import { cn, errorMessage, fmtDuration, fmtNum, fmtRelativeDay, fmtVolume } from "@/lib/utils";
import { getSupabase } from "@/lib/supabase/client";

async function loadPlan(id: string) {
  const [plan, sessions] = await Promise.all([
    api.getPlan(id),
    getSupabase().from("workout_sessions").select("id, name, started_at, duration_seconds, total_volume").eq("plan_id", id).order("started_at", { ascending: false }).limit(5),
  ]);
  return { plan, sessions: sessions.data ?? [] };
}

export default function PlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => loadPlan(id), [id]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader rows={4} />;
  if (!data) return null;
  const { plan, sessions } = data;
  const c = planColor(plan.color);
  const totalSets = plan.plan_exercises.reduce((n, pe) => n + pe.target_sets, 0);
  // grobe Dauer: Sätze × (40 s Arbeit + Pause)
  const estimate = plan.plan_exercises.reduce((s, pe) => s + pe.target_sets * (40 + pe.rest_seconds), 0);

  async function remove() {
    const ok = await confirm({ title: `„${plan.name}“ löschen?`, message: "Der Plan wird gelöscht. Bereits absolvierte Trainings bleiben in deiner Historie erhalten.", confirmLabel: "Löschen", danger: true });
    if (!ok) return;
    try {
      await api.deletePlan(plan.id);
      toast.success("Plan gelöscht");
      router.replace("/plaene");
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  async function duplicate() {
    try {
      const newId = await api.duplicatePlan(plan.id);
      toast.success("Plan dupliziert");
      router.push(`/plaene/${newId}`);
    } catch (e) {
      toast.error("Duplizieren fehlgeschlagen", errorMessage(e));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <span className={cn("h-3 w-3 rounded-full", c.dot)} />
            {plan.name}
          </span>
        }
        subtitle={plan.description ?? undefined}
        back="/plaene"
        action={
          <>
            <Link href={`/plaene/${plan.id}/bearbeiten`}>
              <Button variant="secondary" size="icon" aria-label="Bearbeiten">
                <Pencil className="h-4 w-4" />
              </Button>
            </Link>
            <Button variant="secondary" size="icon" aria-label="Duplizieren" onClick={duplicate}>
              <Copy className="h-4 w-4" />
            </Button>
            <Button variant="danger" size="icon" aria-label="Löschen" onClick={remove}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface p-4 text-center">
          <p className="text-2xl font-bold">{plan.plan_exercises.length}</p>
          <p className="text-xs text-muted">Übungen</p>
        </div>
        <div className="rounded-2xl bg-surface p-4 text-center">
          <p className="text-2xl font-bold">{totalSets}</p>
          <p className="text-xs text-muted">Sätze</p>
        </div>
        <div className="rounded-2xl bg-surface p-4 text-center">
          <p className="text-2xl font-bold">~{Math.round(estimate / 60)}</p>
          <p className="text-xs text-muted">Minuten</p>
        </div>
      </div>

      {plan.muscle_groups.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {plan.muscle_groups.map((m) => (
            <MuscleChip key={m} muscle={m} primary />
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <Link href={`/training?plan=${plan.id}`} className="flex-1">
          <Button size="lg" className="w-full" disabled={plan.plan_exercises.length === 0}>
            <Play className="h-5 w-5 fill-current" /> Training starten
          </Button>
        </Link>
        <Link href={`/kalender?plan=${plan.id}`}>
          <Button size="lg" variant="secondary" aria-label="Im Kalender planen">
            <CalendarPlus className="h-5 w-5" />
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader title="Übungen" />
        {plan.plan_exercises.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Keine Übungen" text="Füge Übungen hinzu, um mit diesem Plan zu trainieren." action={<Link href={`/plaene/${plan.id}/bearbeiten`} className="text-sm font-semibold text-accent">Plan bearbeiten</Link>} />
          </div>
        ) : (
          <ol className="divide-y divide-line/60 px-5 pb-2 pt-2">
            {plan.plan_exercises.map((pe, i) => (
              <li key={pe.id} className="flex items-center gap-3 py-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface-2 text-xs font-bold text-muted">{i + 1}</span>
                <Link href={`/uebungen/${pe.exercise_id}`} className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{pe.exercise.name}</p>
                  <p className="text-xs text-muted">
                    {muscleLabel(pe.exercise.primary_muscle)} · {equipmentLabel(pe.exercise.equipment)}
                  </p>
                  {pe.notes && <p className="mt-0.5 text-xs text-subtle">{pe.notes}</p>}
                </Link>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums">
                    {pe.target_sets} × {pe.target_reps}
                    {pe.target_weight ? ` · ${fmtNum(pe.target_weight, 2)} kg` : ""}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs text-muted">
                    <Timer className="h-3 w-3" /> {pe.rest_seconds}s Pause
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <CardHeader title="Letzte Einheiten" icon={<History className="h-4 w-4" />} />
        <div className="space-y-2 p-5 pt-4">
          {sessions.length === 0 && <p className="text-sm text-muted">Mit diesem Plan wurde noch nicht trainiert.</p>}
          {sessions.map((s) => (
            <Link key={s.id} href={`/verlauf/${s.id}`} className="flex items-center justify-between rounded-2xl bg-surface-2 p-3 text-sm hover:bg-surface-3">
              <span className="font-medium">{fmtRelativeDay(s.started_at)}</span>
              <span className="text-xs text-muted">
                {fmtDuration(s.duration_seconds)} · {fmtVolume(Number(s.total_volume))}
              </span>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
