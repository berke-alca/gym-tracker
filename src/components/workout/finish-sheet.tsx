"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { ActiveWorkout } from "@/lib/workout/active";
import { completedSetCount, elapsedSeconds, totalSetCount } from "@/lib/workout/active";
import { totalVolume } from "@/lib/workout/calc";
import { fmtDuration, fmtVolume } from "@/lib/utils";

export function FinishSheet({ open, onClose, workout, onSave, onDiscard, saving }: { open: boolean; onClose: () => void; workout: ActiveWorkout; onSave: (notes: string) => void; onDiscard: () => void; saving: boolean }) {
  const [notes, setNotes] = useState(workout.notes);
  const done = completedSetCount(workout);
  const total = totalSetCount(workout);
  const volume = totalVolume(workout.exercises.flatMap((e) => e.sets.filter((s) => s.completed)));
  const open_ = total - done;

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
      <div className="grid grid-cols-3 gap-2 text-center">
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
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-lg font-bold">{fmtVolume(volume)}</p>
          <p className="text-[11px] text-muted">Volumen</p>
        </div>
      </div>
      {done === 0 ? (
        <p className="mt-4 rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-200">Du hast noch keinen Satz abgehakt. Hake mindestens einen Satz ab, um das Training zu speichern.</p>
      ) : open_ > 0 ? (
        <p className="mt-4 text-sm text-muted">{open_} nicht abgehakte Sätze werden nicht gespeichert.</p>
      ) : null}
      <Textarea label="Notizen" className="mt-4" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Wie lief's? Energie, Schlaf, Besonderheiten …" />
    </Sheet>
  );
}
