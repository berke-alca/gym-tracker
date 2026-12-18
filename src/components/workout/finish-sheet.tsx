"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { ActiveWorkout } from "@/lib/workout/active";
import { completedSetCount, elapsedSeconds, totalSetCount } from "@/lib/workout/active";
import { cn, fmtDuration, fmtNum } from "@/lib/utils";
import { topSet } from "@/lib/workout/calc";

export function FinishSheet({ open, onClose, workout, onSave, onDiscard, saving }: { open: boolean; onClose: () => void; workout: ActiveWorkout; onSave: (notes: string) => void; onDiscard: () => void; saving: boolean }) {
  const [notes, setNotes] = useState(workout.notes);
  const done = completedSetCount(workout);
  const total = totalSetCount(workout);
  const open_ = total - done;
  // „Letztes Mal → heute“ pro Übung
  const compare = workout.exercises
    .map((e) => {
      const today = topSet(e.sets.filter((x) => x.completed && !x.isWarmup && x.weight !== null && x.reps !== null).map((x) => ({ weight: x.weight!, reps: x.reps! })));
      const last = topSet(e.lastSets);
      return { id: e.id, name: e.name, today, last, delta: today && last ? Math.round((today.weight - last.weight) * 100) / 100 : null };
    })
    .filter((c) => c.today);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Training beenden"
      footer={
        <div className="space-y-2">
          <Button size="lg" className="w-full" disabled={done === 0} loading={saving} onClick={() => onSave(notes)}>
            Training speichern
          </Button>
          <Button variant="ghost" className="w-full text-red-300 hover:text-red-200" onClick={onDiscard}>
            Training verwerfen
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-lg font-bold">{fmtDuration(elapsedSeconds(workout))}</p>
          <p className="text-[11px] text-muted">Dauer</p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-lg font-bold">
            {done}/{total}
          </p>
          <p className="text-[11px] text-muted">Sätze</p>
        </div>
      </div>
      {compare.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-line/70">
          {compare.map((c, i) => (
            <div key={c.id} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-line/60")}>
              <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
              <span className="shrink-0 text-sm tabular-nums text-muted">
                {c.last ? `${fmtNum(c.last.weight, 2)} → ` : ""}
                <span className="font-bold text-fg">{fmtNum(c.today!.weight, 2)} kg</span>
              </span>
              {c.delta !== null && c.delta !== 0 && (
                <span className={cn("shrink-0 text-sm font-semibold tabular-nums", c.delta > 0 ? "text-accent" : "text-sky-300")}>
                  {c.delta > 0 ? "+" : ""}
                  {fmtNum(c.delta, 2)}
                </span>
              )}
            </div>
          ))}
          <p className="border-t border-line/60 bg-surface-2 px-4 py-2 text-xs text-muted">Wird automatisch in „Gewichte“ gespeichert.</p>
        </div>
      )}
      {done === 0 ? (
        <p className="mt-4 rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-200">Du hast noch keinen Satz abgehakt. Hake mindestens einen Satz ab, um das Training zu speichern.</p>
      ) : open_ > 0 ? (
        <p className="mt-4 text-sm text-muted">{open_} nicht abgehakte Sätze werden nicht gespeichert.</p>
      ) : null}
      <Textarea label="Notizen" className="mt-4" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Wie lief's? Energie, Schlaf, Besonderheiten …" />
    </Sheet>
  );
}
