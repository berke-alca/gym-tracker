"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ClipboardList, Pencil, Plus, Settings2, Trash2, Trophy, TrendingUp } from "lucide-react";
import { MachineNoteSheet } from "@/components/exercises/machine-note-sheet";
import * as api from "@/lib/api";
import { getSupabase } from "@/lib/supabase/client";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { MuscleChip } from "@/components/exercises/muscle-chips";
import { TrendChart } from "@/components/charts";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { RECORD_TYPES, equipmentLabel, planColor, type RecordType } from "@/lib/constants";
import { estimateOneRepMax } from "@/lib/workout/calc";
import { cn, errorMessage, fmtDate, fmtDateShort, fmtNum } from "@/lib/utils";

async function loadExercise(id: string) {
  const sb = getSupabase();
  const [exercise, plans, records, facts, machine] = await Promise.all([
    api.getExercise(id),
    api.listPlans(),
    sb.from("current_records").select("*").eq("exercise_id", id),
    sb.from("workout_set_facts").select("session_id, started_at, weight, reps, is_warmup").eq("exercise_id", id).order("started_at").limit(1000),
    api.getExerciseNote(id),
  ]);
  if (records.error) throw new Error(records.error.message);
  if (facts.error) throw new Error(facts.error.message);
  return { exercise, plans, records: (records.data ?? []).filter((r) => r.record_type !== "max_satzvolumen"), facts: facts.data ?? [], machine };
}

export default function ExerciseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useAsync(() => loadExercise(id), [id]);
  const [machineOpen, setMachineOpen] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    const path = data?.exercise.image_path;
    if (path) api.signedUrls("exercise-images", [path]).then((m) => setImage(m[path] ?? null)).catch(() => setImage(null));
  }, [data?.exercise.image_path]);

  const history = useMemo(() => {
    if (!data) return [];
    const bySession = new Map<string, { date: string; best: number; e1rm: number }>();
    for (const f of data.facts) {
      if (f.is_warmup || !f.session_id || !f.started_at) continue;
      const cur = bySession.get(f.session_id) ?? { date: f.started_at, best: 0, e1rm: 0 };
      cur.best = Math.max(cur.best, Number(f.weight));
      cur.e1rm = Math.max(cur.e1rm, estimateOneRepMax(Number(f.weight), Number(f.reps)) ?? 0);
      bySession.set(f.session_id, cur);
    }
    return [...bySession.values()].map((s) => ({ label: fmtDateShort(s.date), value: s.best, detail: s.e1rm ? `geschätztes 1RM ${fmtNum(s.e1rm, 1)} kg` : undefined }));
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader rows={4} />;
  if (!data) return null;
  const { exercise: ex, plans, records } = data;
  const inPlans = plans.filter((p) => p.plan_exercises.some((pe) => pe.exercise_id === ex.id));

  async function remove() {
    const ok = await confirm({ title: "Übung löschen?", message: "Die Übung wird aus allen Plänen entfernt. Vergangene Trainings bleiben erhalten.", confirmLabel: "Löschen", danger: true });
    if (!ok) return;
    try {
      await api.deleteExercise(ex.id);
      toast.success("Übung gelöscht");
      router.replace("/uebungen");
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  async function addToPlan(plan: api.PlanWithExercises) {
    setAdding(plan.id);
    try {
      await api.savePlan(
        {
          name: plan.name,
          description: plan.description,
          color: plan.color,
          muscle_groups: Array.from(new Set([...plan.muscle_groups, ex.primary_muscle])),
          exercises: [
            ...plan.plan_exercises.map((pe) => ({ id: pe.id, exercise_id: pe.exercise_id, target_sets: pe.target_sets, target_reps: pe.target_reps, target_weight: pe.target_weight, rest_seconds: pe.rest_seconds, notes: pe.notes })),
            { exercise_id: ex.id, target_sets: 3, target_reps: 10, target_weight: null, rest_seconds: 90, notes: null },
          ],
        },
        plan.id,
      );
      toast.success(`Zu „${plan.name}“ hinzugefügt`);
      setAddOpen(false);
      reload();
    } catch (e) {
      toast.error("Hinzufügen fehlgeschlagen", errorMessage(e));
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={ex.name}
        subtitle={equipmentLabel(ex.equipment)}
        back="/uebungen"
        action={
          ex.user_id ? (
            <>
              <Link href={`/uebungen/${ex.id}/bearbeiten`}>
                <Button variant="secondary" size="icon" aria-label="Bearbeiten">
                  <Pencil className="h-4 w-4" />
                </Button>
              </Link>
              <Button variant="danger" size="icon" aria-label="Löschen" onClick={remove}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Mein Gewicht & Maschine */}
      <button
        type="button"
        onClick={() => setMachineOpen(true)}
        className="flex w-full items-center gap-4 rounded-[var(--radius-card)] border border-accent/30 bg-accent/[0.06] p-5 text-left transition hover:bg-accent/10"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent text-accent-fg">
          <Settings2 className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wider text-accent">Mein Gewicht</span>
          {data.machine?.weight != null || data.machine?.note ? (
            <>
              <span className="block text-2xl font-bold tabular-nums">{data.machine.weight != null ? `${fmtNum(data.machine.weight, 2)} kg` : "–"}</span>
              {data.machine.note && <span className="block truncate text-sm text-muted">{data.machine.note}</span>}
            </>
          ) : (
            <span className="block text-sm text-muted">Tippen, um dein Gewicht und die Maschinen-Einstellung zu notieren</span>
          )}
        </span>
        <Pencil className="h-4 w-4 shrink-0 text-subtle" />
      </button>
      {machineOpen && (
        <MachineNoteSheet
          open
          onClose={() => setMachineOpen(false)}
          exerciseId={ex.id}
          exerciseName={ex.name}
          initial={data.machine}
          onSaved={(info) => setData((d) => (d ? { ...d, machine: info } : d))}
        />
      )}

      <Card className="overflow-hidden">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={ex.name} className="max-h-72 w-full object-cover" />
        )}
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-1.5">
            <MuscleChip muscle={ex.primary_muscle} primary />
            {ex.secondary_muscles.map((m) => (
              <MuscleChip key={m} muscle={m} />
            ))}
          </div>
          {ex.description ? <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{ex.description}</p> : <p className="text-sm text-subtle">Keine Beschreibung.</p>}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Persönliche Rekorde" icon={<Trophy className="h-4 w-4" />} />
          <div className="grid grid-cols-2 gap-2 p-5 pt-4">
            {(Object.keys(RECORD_TYPES) as RecordType[]).map((t) => {
              const r = records.find((x) => x.record_type === t);
              return (
                <div key={t} className="rounded-2xl bg-surface-2 p-3">
                  <p className="text-[11px] text-muted">{RECORD_TYPES[t]}</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {r?.value != null ? (t === "max_wiederholungen" ? `${fmtNum(Number(r.value), 0)} Wdh.` : `${fmtNum(Number(r.value), 1)} kg`) : "–"}
                  </p>
                  {r?.achieved_at && <p className="text-[11px] text-subtle">{fmtDate(r.achieved_at)}</p>}
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="In Trainingsplänen"
            icon={<ClipboardList className="h-4 w-4" />}
            action={
              <Button size="sm" variant="secondary" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" /> Zu Plan
              </Button>
            }
          />
          <div className="space-y-2 p-5 pt-4">
            {inPlans.length === 0 && <p className="text-sm text-muted">In keinem Plan enthalten.</p>}
            {inPlans.map((p) => (
              <Link key={p.id} href={`/plaene/${p.id}`} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-sm font-medium hover:bg-surface-3">
                <span className={cn("h-2.5 w-2.5 rounded-full", planColor(p.color).dot)} /> {p.name}
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Entwicklung" subtitle="Schwerster Satz pro Training" icon={<TrendingUp className="h-4 w-4" />} />
        <div className="p-5 pt-3">
          {history.length > 0 ? <TrendChart data={history} unit="kg" valueLabel="Gewicht" /> : <EmptyState title="Noch keine Daten" text="Sobald du diese Übung trainierst, siehst du hier deine Entwicklung." className="py-6" />}
        </div>
      </Card>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Zu Trainingsplan hinzufügen">
        <div className="space-y-2">
          {plans.length === 0 && (
            <p className="text-sm text-muted">
              Du hast noch keine Pläne. <Link href="/plaene/neu" className="text-accent">Plan erstellen</Link>
            </p>
          )}
          {plans.map((p) => {
            const contains = p.plan_exercises.some((pe) => pe.exercise_id === ex.id);
            return (
              <button
                key={p.id}
                type="button"
                disabled={contains || adding !== null}
                onClick={() => addToPlan(p)}
                className="flex w-full items-center justify-between rounded-2xl bg-surface-2 p-3.5 text-left text-sm font-medium hover:bg-surface-3 disabled:opacity-50"
              >
                <span className="flex items-center gap-3">
                  <span className={cn("h-2.5 w-2.5 rounded-full", planColor(p.color).dot)} />
                  {p.name}
                </span>
                <span className="text-xs text-muted">{contains ? "Bereits enthalten" : adding === p.id ? "Wird hinzugefügt …" : `${p.plan_exercises.length} Übungen`}</span>
              </button>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
