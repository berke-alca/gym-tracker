"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Dumbbell, NotebookPen, Pencil, Plus, Settings2, Trash2, Trophy } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnSynced } from "@/components/providers/sync-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { TrendChart } from "@/components/charts";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { LogEntrySheet, type LogEntryInitial } from "@/components/strength/log-entry-sheet";
import { MachineNoteSheet } from "@/components/exercises/machine-note-sheet";
import { buildDiary, summarize, type DiaryEntry } from "@/lib/strength";
import { cn, errorMessage, fmtDateShort, fmtMonth, fmtNum, fmtRelativeDay, fromISODate } from "@/lib/utils";

async function load(id: string) {
  const [exercise, facts, logs, note] = await Promise.all([api.getExercise(id), api.listSetFactsForExercise(id), api.listStrengthLogs(id), api.getExerciseNote(id)]);
  const diary = buildDiary(facts, logs);
  const names = await api.sessionNames(diary.filter((d) => d.sessionId).map((d) => d.sessionId!));
  return { exercise, diary, names, note };
}

function fmtDiaryDate(iso: string) {
  return fromISODate(iso).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

export default function WeightDiaryPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync(() => load(id), [id]);
  useOnSynced(reload);
  const confirm = useConfirm();
  const toast = useToast();
  const [entry, setEntry] = useState<Partial<LogEntryInitial> | null>(null);
  const [machineOpen, setMachineOpen] = useState(false);

  const summary = useMemo(() => (data ? summarize(data.diary) : null), [data]);
  const chart = useMemo(
    () =>
      data
        ? [...data.diary].reverse().map((d) => ({
            label: fmtDateShort(d.date),
            value: d.weight,
            detail: `${d.reps ? `× ${d.reps} · ` : ""}${d.source === "training" ? "Training" : "Eintrag"}`,
          }))
        : [],
    [data],
  );
  // Nach Monat gruppiert, wie in einem Tagebuch
  const months = useMemo(() => {
    const m = new Map<string, DiaryEntry[]>();
    for (const d of data?.diary ?? []) {
      const k = d.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), d]);
    }
    return [...m.entries()];
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader rows={4} />;
  if (!data) return null;
  const { exercise: ex, note } = data;

  async function remove(d: DiaryEntry) {
    if (!d.logId) return;
    const ok = await confirm({ title: "Eintrag löschen?", message: `${fmtNum(d.weight, 2)} kg vom ${fmtDiaryDate(d.date)} wird entfernt.`, confirmLabel: "Löschen", danger: true });
    if (!ok) return;
    try {
      await api.deleteStrengthLog(d.logId, ex.id);
      toast.success("Eintrag gelöscht");
      reload();
    } catch (e) {
      toast.error("Löschen fehlgeschlagen", errorMessage(e));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={ex.name} back="/gewichte" />

      {/* Aktueller Stand */}
      <Card className="p-5">
        <p className="text-sm font-medium text-muted">Aktuell</p>
        {summary ? (
          <>
            <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums">
              {fmtNum(summary.current.weight, 2)}
              <span className="ml-1 text-xl font-semibold text-muted">kg</span>
              {summary.current.reps && <span className="ml-2 text-2xl font-semibold text-muted">× {summary.current.reps}</span>}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="text-muted">{fmtRelativeDay(summary.current.date)}</span>
              {summary.delta !== null && summary.delta !== 0 && (
                <span className={cn("inline-flex items-center gap-0.5 font-semibold", summary.delta > 0 ? "text-accent" : "text-sky-300")}>
                  {summary.delta > 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                  {summary.delta > 0 ? "+" : ""}
                  {fmtNum(summary.delta, 2)} kg zum Mal davor
                </span>
              )}
              {summary.best.key !== summary.current.key && (
                <span className="inline-flex items-center gap-1 text-muted">
                  <Trophy className="h-4 w-4 text-amber-300" /> Bestwert {fmtNum(summary.best.weight, 2)} kg
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="mt-1 text-lg text-muted">Noch kein Gewicht eingetragen</p>
        )}
        <button type="button" onClick={() => setMachineOpen(true)} className="mt-4 flex w-full items-center gap-2 rounded-2xl bg-surface-2 px-4 py-3 text-left text-sm hover:bg-surface-3">
          <Settings2 className="h-4 w-4 shrink-0 text-accent" />
          <span className={cn("min-w-0 flex-1 truncate", note?.note ? "text-fg" : "text-muted")}>{note?.note ?? "Maschine & Einstellung notieren (z. B. Sitz 4)"}</span>
          <Pencil className="h-4 w-4 shrink-0 text-subtle" />
        </button>
      </Card>

      <Button size="lg" className="w-full" onClick={() => setEntry({ weight: summary?.current.weight ?? null })}>
        <Plus className="h-5 w-5" /> Heute eintragen
      </Button>

      {chart.length >= 2 && (
        <Card className="p-4 pt-5">
          <p className="mb-2 px-1 text-sm font-medium text-muted">Verlauf</p>
          <TrendChart data={chart} unit="kg" valueLabel="Gewicht" height={200} />
        </Card>
      )}

      {/* Tagebuch */}
      {data.diary.length === 0 ? (
        <EmptyState icon={<NotebookPen className="h-5 w-5" />} title="Tagebuch ist leer" text="Trag ein, was du heute geschafft hast. Trainings mit dieser Übung erscheinen hier automatisch." />
      ) : (
        <div className="space-y-5">
          {months.map(([month, entries]) => (
            <section key={month}>
              <h2 className="mb-2 text-sm font-semibold text-muted">{fmtMonth(`${month}-01`)}</h2>
              <ol className="overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface">
                {entries.map((d, idx) => (
                  <li key={d.key} className={cn("flex items-start gap-3 px-4 py-3.5", idx > 0 && "border-t border-line/60")}>
                    <div className="w-16 shrink-0 pt-0.5 text-sm text-muted">{fmtDiaryDate(d.date)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-lg font-bold tabular-nums">
                        {fmtNum(d.weight, 2)} kg{d.reps ? <span className="font-semibold text-muted"> × {d.reps}</span> : null}
                      </p>
                      {d.source === "training" ? (
                        <>
                          {d.sets.length > 1 && <p className="truncate text-sm text-muted">{d.sets.map((s) => `${fmtNum(s.weight, 2)}×${s.reps}`).join(" · ")}</p>}
                          <Link href={`/verlauf/${d.sessionId}`} className="inline-flex items-center gap-1 text-xs text-subtle hover:text-fg">
                            <Dumbbell className="h-3 w-3" /> {data.names[d.sessionId!] ?? "Training"}
                          </Link>
                        </>
                      ) : (
                        <p className="text-xs text-subtle">
                          <NotebookPen className="mr-1 inline h-3 w-3" />
                          Eigener Eintrag{d.note ? ` · ${d.note}` : ""}
                        </p>
                      )}
                    </div>
                    {d.source === "manuell" && (
                      <div className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => setEntry({ date: d.date, weight: d.weight, reps: d.reps, note: d.note ?? null })} className="grid h-9 w-9 place-items-center rounded-xl text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Eintrag bearbeiten">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => remove(d)} className="grid h-9 w-9 place-items-center rounded-xl text-subtle hover:bg-surface-2 hover:text-red-300" aria-label="Eintrag löschen">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <Link href={`/uebungen/${ex.id}`} className="block py-2 text-center text-sm text-subtle hover:text-fg">
        Übungsdetails & Rekorde →
      </Link>

      {entry && <LogEntrySheet open onClose={() => setEntry(null)} exerciseId={ex.id} exerciseName={ex.name} initial={entry} onSaved={reload} />}
      {machineOpen && (
        <MachineNoteSheet open onClose={() => setMachineOpen(false)} exerciseId={ex.id} exerciseName={ex.name} initial={note} onSaved={() => reload()} noteOnly />
      )}
    </div>
  );
}
