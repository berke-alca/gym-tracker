"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Clock, Dumbbell, Layers, Pencil, Trash2, Trophy, Weight } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, ErrorState, PageLoader } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/input";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { RECORD_TYPES, muscleLabel, planColor, type RecordType } from "@/lib/constants";
import { bestSet, estimateOneRepMax, totalVolume } from "@/lib/workout/calc";
import { cn, errorMessage, fmtDateLong, fmtDuration, fmtNum, fmtTime, fmtVolume } from "@/lib/utils";

async function load(id: string) {
  const [session, records] = await Promise.all([api.getSession(id), api.recordsForSession(id)]);
  return { session, records };
}

export default function SessionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => load(id), [id]);
  const [editNotes, setEditNotes] = useState<string | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader rows={4} />;
  if (!data) return null;
  const { session: s, records } = data;
  const setCount = s.workout_exercises.reduce((n, we) => n + we.workout_sets.length, 0);

  async function remove() {
    const ok = await confirm({ title: "Training löschen?", message: "Das Training und alle dabei aufgestellten Rekorde werden dauerhaft gelöscht.", confirmLabel: "Löschen", danger: true });
    if (!ok) return;
    try {
      await api.deleteSession(s.id);
      toast.success("Training gelöscht");
      router.replace("/verlauf");
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  async function saveNotes() {
    setSavingNotes(true);
    try {
      await api.updateSessionMeta(s.id, { notes: editNotes?.trim() || null });
      setEditNotes(null);
      reload();
    } catch (e) {
      toast.error("Speichern fehlgeschlagen", errorMessage(e));
    } finally {
      setSavingNotes(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={s.name}
        subtitle={`${fmtDateLong(s.started_at)} · ${fmtTime(s.started_at)} Uhr`}
        back="/verlauf"
        action={
          <Button variant="danger" size="icon" aria-label="Training löschen" onClick={remove}>
            <Trash2 className="h-4 w-4" />
          </Button>
        }
      />

      {s.plan && (
        <Link href={`/plaene/${s.plan.id}`} className="inline-flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5 text-sm">
          <span className={cn("h-2 w-2 rounded-full", planColor(s.plan.color).dot)} /> {s.plan.name}
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { icon: Clock, label: "Dauer", value: fmtDuration(s.duration_seconds) },
          { icon: Weight, label: "Volumen", value: fmtVolume(Number(s.total_volume)) },
          { icon: Dumbbell, label: "Übungen", value: s.workout_exercises.length },
          { icon: Layers, label: "Sätze", value: setCount },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-surface p-4">
            <k.icon className="h-4 w-4 text-accent" />
            <p className="mt-2 text-xl font-bold">{k.value}</p>
            <p className="text-xs text-muted">{k.label}</p>
          </div>
        ))}
      </div>

      {records.length > 0 && (
        <Card className="border-amber-400/30 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-300">
            <Trophy className="h-4 w-4" /> {records.length} neue{records.length === 1 ? "r" : ""} Rekord{records.length === 1 ? "" : "e"}
          </p>
          <ul className="space-y-1 text-sm">
            {records.map((r) => {
              const we = s.workout_exercises.find((x) => x.exercise_id === r.exercise_id);
              const unit = r.record_type === "max_wiederholungen" ? "Wdh." : "kg";
              return (
                <li key={r.id} className="flex justify-between gap-2">
                  <span className="truncate text-muted">
                    {we?.exercise_name} · {RECORD_TYPES[r.record_type as RecordType]}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {fmtNum(Number(r.value), 1)} {unit}
                    {r.previous_value !== null && <span className="ml-1 text-xs text-subtle">(vorher {fmtNum(Number(r.previous_value), 1)})</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="space-y-3">
        {s.workout_exercises.map((we) => {
          const sets = we.workout_sets.map((x) => ({ weight: Number(x.weight), reps: x.reps, isWarmup: x.is_warmup, completed: x.completed }));
          const best = bestSet(sets);
          const hasPr = records.some((r) => r.exercise_id === we.exercise_id);
          let n = 0;
          return (
            <Card key={we.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {we.exercise_id ? (
                    <Link href={`/uebungen/${we.exercise_id}`} className="truncate font-semibold hover:text-accent">
                      {we.exercise_name}
                    </Link>
                  ) : (
                    <p className="truncate font-semibold">{we.exercise_name}</p>
                  )}
                  <p className="text-xs text-muted">
                    {muscleLabel(we.primary_muscle)} · Volumen {fmtVolume(totalVolume(sets))}
                    {best && estimateOneRepMax(best.weight, best.reps) ? ` · 1RM ≈ ${fmtNum(estimateOneRepMax(best.weight, best.reps), 1)} kg` : ""}
                  </p>
                </div>
                {hasPr && (
                  <Badge tone="warning">
                    <Trophy className="h-3 w-3" /> PR
                  </Badge>
                )}
              </div>
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-subtle">
                    <th className="w-12 pb-1 font-semibold">Satz</th>
                    <th className="pb-1 font-semibold">Gewicht</th>
                    <th className="pb-1 font-semibold">Wdh.</th>
                    <th className="pb-1 text-right font-semibold">Volumen</th>
                  </tr>
                </thead>
                <tbody>
                  {we.workout_sets.map((set) => {
                    if (!set.is_warmup) n++;
                    return (
                      <tr key={set.id} className="border-t border-line/50">
                        <td className={cn("py-1.5 font-semibold", set.is_warmup ? "text-amber-300" : "text-muted")}>{set.is_warmup ? "W" : n}</td>
                        <td className="py-1.5 tabular-nums">{fmtNum(Number(set.weight), 2)} kg</td>
                        <td className="py-1.5 tabular-nums">{set.reps}</td>
                        <td className="py-1.5 text-right tabular-nums text-muted">{fmtNum(Number(set.weight) * set.reps, 0)} kg</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {we.notes && <p className="mt-2 text-xs text-muted">📝 {we.notes}</p>}
            </Card>
          );
        })}
      </div>

      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold">Notizen</p>
          {editNotes === null && (
            <Button variant="ghost" size="sm" onClick={() => setEditNotes(s.notes ?? "")}>
              <Pencil className="h-3.5 w-3.5" /> Bearbeiten
            </Button>
          )}
        </div>
        {editNotes === null ? (
          <p className="whitespace-pre-line text-sm text-muted">{s.notes || "Keine Notizen."}</p>
        ) : (
          <div className="space-y-2">
            <Textarea value={editNotes} maxLength={2000} onChange={(e) => setEditNotes(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditNotes(null)}>
                Abbrechen
              </Button>
              <Button size="sm" loading={savingNotes} onClick={saveNotes}>
                Speichern
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
