"use client";

import { useState } from "react";
import * as api from "@/lib/api";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { errorMessage, fmtNum, parseDecimal, todayISO } from "@/lib/utils";

export interface LogEntryInitial {
  date: string;
  weight: number | null;
  reps: number | null;
  note: string | null;
}

/** Schneller Tagebucheintrag: „Heute 65 kg × 8 an der Beinpresse“. */
export function LogEntrySheet({
  open,
  onClose,
  exerciseId,
  exerciseName,
  initial,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  exerciseId: string;
  exerciseName: string;
  initial?: Partial<LogEntryInitial>;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [weight, setWeight] = useState(initial?.weight != null ? fmtNum(initial.weight, 2) : "");
  const [reps, setReps] = useState(initial?.reps != null ? String(initial.reps) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const w = parseDecimal(weight);
    if (w === null || !Number.isFinite(w) || w < 0 || w > 2000) return setError("Bitte ein Gewicht zwischen 0 und 2000 kg eingeben.");
    const r = reps.trim() === "" ? null : parseInt(reps, 10);
    if (r !== null && (!Number.isFinite(r) || r < 1 || r > 1000)) return setError("Wiederholungen bitte zwischen 1 und 1000.");
    if (!date || date > todayISO()) return setError("Bitte ein Datum bis heute wählen.");
    setSaving(true);
    setError(null);
    try {
      await api.saveStrengthLog({ exerciseId, date, weight: w, reps: r, note });
      toast.success("Eingetragen", `${exerciseName}: ${fmtNum(w, 2)} kg${r ? ` × ${r}` : ""}`);
      onSaved();
      onClose();
    } catch (e) {
      setError(navigator.onLine ? errorMessage(e) : "Du bist offline. Eintragen geht, sobald du wieder Netz hast.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={exerciseName}
      footer={
        <Button size="lg" className="w-full" loading={saving} onClick={save}>
          Eintragen
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Gewicht"
            inputMode="decimal"
            suffix="kg"
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, ""))}
            placeholder="0"
            className="text-xl font-bold"
          />
          <Input
            label="Wdh. (optional)"
            inputMode="numeric"
            value={reps}
            onChange={(e) => setReps(e.target.value.replace(/\D/g, ""))}
            placeholder="–"
            className="text-xl font-bold"
          />
        </div>
        <Input label="Datum" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Notiz (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. ging leicht, neue Maschine" />
        <p className="text-xs text-subtle">Pro Tag gibt es einen eigenen Eintrag. Speicherst du für denselben Tag erneut, wird er ersetzt. Trainings landen automatisch im Tagebuch.</p>
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
      </div>
    </Sheet>
  );
}
