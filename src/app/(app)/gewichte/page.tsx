"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight, NotebookPen, Plus, Search } from "lucide-react";
import * as api from "@/lib/api";
import { useAsync } from "@/lib/hooks/use-async";
import { useOnline } from "@/lib/hooks/use-online";
import { useOnSynced } from "@/components/providers/sync-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { ExercisePicker } from "@/components/exercises/exercise-picker";
import { LogEntrySheet } from "@/components/strength/log-entry-sheet";
import { buildOverview } from "@/lib/strength";
import { cn, fmtNum, fmtRelativeDay } from "@/lib/utils";

async function load() {
  const [exercises, facts, logs, notes] = await Promise.all([api.listExercises(), api.listSetFacts(), api.listStrengthLogs(), api.listExerciseNotes()]);
  return { exercises, rows: buildOverview(exercises, facts, logs, notes) };
}

export default function WeightsPage() {
  const { data, error, loading, reload } = useAsync(load, []);
  useOnSynced(reload);
  const online = useOnline();
  const [q, setQ] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [entryFor, setEntryFor] = useState<api.Exercise | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.machineNote?.toLowerCase().includes(needle));
  }, [data, q]);

  return (
    <div>
      <PageHeader title="Meine Gewichte" subtitle="Dein Kraft-Tagebuch: was du an welcher Maschine schaffst" />

      <Button size="lg" className="mb-5 w-full" onClick={() => setPickerOpen(true)}>
        <Plus className="h-5 w-5" /> Gewicht eintragen
      </Button>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <PageLoader rows={5} />}

      {data && data.rows.length === 0 && (
        <EmptyState
          icon={<NotebookPen className="h-5 w-5" />}
          title="Noch keine Einträge"
          text="Trag ein, was du an einer Maschine schaffst, oder mach ein Training. Beides landet automatisch hier."
        />
      )}

      {data && data.rows.length > 0 && (
        <>
          {data.rows.length > 6 && (
            <div className="relative mb-4">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Maschine oder Übung suchen …"
                className="h-12 w-full rounded-2xl border border-line bg-surface-2 pl-11 pr-4 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none"
              />
            </div>
          )}
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-surface">
            {rows.map((r, idx) => {
              const s = r.summary;
              return (
                <Link key={r.exerciseId} href={`/gewichte/${r.exerciseId}`} className={cn("flex items-center gap-3 px-4 py-4 transition hover:bg-surface-2", idx > 0 && "border-t border-line/60")}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-semibold">{r.name}</p>
                    <p className="truncate text-sm text-muted">
                      {[r.machineNote, s ? fmtRelativeDay(s.current.date) : "noch kein Gewicht"].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {s && (
                    <div className="shrink-0 text-right">
                      <p className="text-xl font-bold tabular-nums">
                        {fmtNum(s.current.weight, 2)}
                        <span className="ml-0.5 text-sm font-medium text-muted">kg</span>
                      </p>
                      {s.delta !== null && s.delta !== 0 ? (
                        <p className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", s.delta > 0 ? "text-accent" : "text-sky-300")}>
                          {s.delta > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                          {s.delta > 0 ? "+" : ""}
                          {fmtNum(s.delta, 2)} kg
                        </p>
                      ) : s.current.reps ? (
                        <p className="text-xs text-muted">× {s.current.reps}</p>
                      ) : null}
                    </div>
                  )}
                  <ChevronRight className="h-5 w-5 shrink-0 text-subtle" />
                </Link>
              );
            })}
            {rows.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">Nichts gefunden.</p>}
          </div>
        </>
      )}

      <Link href="/uebungen" className="mt-6 block py-2 text-center text-[15px] font-semibold text-muted hover:text-fg">
        Alle Übungen & Maschinen verwalten →
      </Link>

      {data && (
        <ExercisePicker
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          exercises={data.exercises}
          multi={false}
          online={online}
          title="Welche Maschine / Übung?"
          onPick={(list) => {
            setPickerOpen(false);
            if (list[0]) setEntryFor(list[0]);
          }}
          onCreated={() => reload()}
        />
      )}
      {entryFor && <LogEntrySheet open onClose={() => setEntryFor(null)} exerciseId={entryFor.id} exerciseName={entryFor.name} onSaved={reload} />}
    </div>
  );
}
