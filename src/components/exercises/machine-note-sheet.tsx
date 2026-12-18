"use client";

import { useState } from "react";
import * as api from "@/lib/api";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { errorMessage, fmtNum, parseDecimal } from "@/lib/utils";

export interface MachineInfo {
  weight: number | null;
  note: string | null;
}

/**
 * Bottom-Sheet für „Mein Gewicht“ und eine kurze Maschinen-Notiz.
 * Wird in der Übungsdetailseite und im Live-Training verwendet.
 */
export function MachineNoteSheet({
  open,
  onClose,
  exerciseId,
  exerciseName,
  initial,
  onSaved,
  noteOnly = false,
}: {
  noteOnly?: boolean;
  open: boolean;
  onClose: () => void;
  exerciseId: string;
  exerciseName: string;
  initial: MachineInfo | null;
  onSaved: (info: MachineInfo) => void;
}) {
  const toast = useToast();
  const [weight, setWeight] = useState(initial?.weight != null ? fmtNum(initial.weight, 2) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const w = noteOnly ? (initial?.weight ?? null) : weight.trim() === "" ? null : parseDecimal(weight);
    if (w !== null && (!Number.isFinite(w) || w < 0 || w > 2000)) return setError("Bitte ein Gewicht zwischen 0 und 2000 kg eingeben.");
    setSaving(true);
    setError(null);
    try {
      const clean = note.trim() || null;
      await api.saveExerciseNote(exerciseId, w, clean);
      onSaved({ weight: w, note: clean });
      toast.success("Gespeichert");
      onClose();
    } catch (e) {
      setError(navigator.onLine ? errorMessage(e) : "Du bist offline. Speichern geht, sobald du wieder Netz hast.");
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
          Speichern
        </Button>
      }
    >
      <div className="space-y-4">
        {!noteOnly && (
        <Input
          label="Mein Gewicht"
          inputMode="decimal"
          suffix="kg"
          value={weight}
          onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, ""))}
          placeholder="z. B. 60"
          hint="Was du hier aktuell schaffst. Landet im Kraft-Tagebuch und wird im Training vorgeschlagen."
          className="text-lg font-semibold"
        />
        )}
        <Input
          label="Maschine & Einstellung"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="z. B. Gerät Nr. 12, Sitz Stufe 4"
        />
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
      </div>
    </Sheet>
  );
}

/** Kurzer Text für Anzeigen: „60 kg · Sitz 4“. */
export function machineSummary(info: MachineInfo | null | undefined): string | null {
  if (!info) return null;
  const parts = [info.weight != null ? `${fmtNum(info.weight, 2)} kg` : null, info.note].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
