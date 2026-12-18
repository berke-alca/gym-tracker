"use client";

import Link from "next/link";
import { ClipboardList, Copy, Play, Plus } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { MuscleChip } from "@/components/exercises/muscle-chips";
import { planColor } from "@/lib/constants";
import { cn, errorMessage } from "@/lib/utils";

export default function PlansPage() {
  const { data, error, loading, reload } = useAsync(api.listPlans, []);
  const toast = useToast();

  async function duplicate(id: string) {
    try {
      await api.duplicatePlan(id);
      toast.success("Plan dupliziert");
      reload();
    } catch (e) {
      toast.error("Duplizieren fehlgeschlagen", errorMessage(e));
    }
  }

  return (
    <div>
      <PageHeader
        back="/"
        title="Trainingspläne"
        subtitle={data ? `${data.length} ${data.length === 1 ? "Plan" : "Pläne"}` : undefined}
        action={
          <Link href="/plaene/neu">
            <Button size="sm">
              <Plus className="h-4 w-4" /> Neuer Plan
            </Button>
          </Link>
        }
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={3} />}
      {data && data.length === 0 && (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" />}
          title="Noch keine Trainingspläne"
          text="Erstelle deinen ersten Plan – z. B. Push, Pull, Legs oder Ganzkörper. Vorlagen helfen beim Start."
          action={
            <Link href="/plaene/neu">
              <Button>
                <Plus className="h-4 w-4" /> Plan erstellen
              </Button>
            </Link>
          }
        />
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {data?.map((p) => {
          const c = planColor(p.color);
          const totalSets = p.plan_exercises.reduce((n, pe) => n + pe.target_sets, 0);
          return (
            <div key={p.id} className="group relative overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface p-5 shadow-card transition hover:border-line animate-fade-in">
              <div className={cn("absolute inset-y-0 left-0 w-1", c.dot)} />
              <Link href={`/plaene/${p.id}`} className="absolute inset-0" aria-label={p.name} />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold tracking-tight">{p.name}</h2>
                  <p className="text-xs text-muted">
                    {p.plan_exercises.length} Übungen · {totalSets} Sätze
                  </p>
                </div>
                <div className="relative z-10 flex gap-1">
                  <Button variant="ghost" size="icon" aria-label="Duplizieren" onClick={() => duplicate(p.id)}>
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Link href={`/training?plan=${p.id}`}>
                    <Button size="icon" aria-label="Training starten">
                      <Play className="h-4 w-4 fill-current" />
                    </Button>
                  </Link>
                </div>
              </div>
              {p.muscle_groups.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {p.muscle_groups.slice(0, 5).map((m) => (
                    <MuscleChip key={m} muscle={m} />
                  ))}
                </div>
              )}
              {p.plan_exercises.length > 0 && <p className="mt-3 line-clamp-2 text-sm text-muted">{p.plan_exercises.map((pe) => pe.exercise.name).join(" · ")}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
