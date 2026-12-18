"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import type { Exercise } from "@/lib/api";
import { EQUIPMENT_KEYS, MUSCLE_KEYS, equipmentLabel, muscleLabel } from "@/lib/constants";
import { Sheet } from "@/components/ui/sheet";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ExerciseForm } from "./exercise-form";
import { cn } from "@/lib/utils";

export function filterExercises(list: Exercise[], q: string, muscle: string, equipment: string) {
  const query = q.trim().toLowerCase();
  return list.filter(
    (e) =>
      (!query || e.name.toLowerCase().includes(query) || muscleLabel(e.primary_muscle).toLowerCase().includes(query)) &&
      (!muscle || e.primary_muscle === muscle || e.secondary_muscles.includes(muscle)) &&
      (!equipment || e.equipment === equipment),
  );
}

/** Auswahl-Sheet für Übungen (Mehrfachauswahl) mit Suche, Filtern und "Neue Übung". */
export function ExercisePicker({
  open,
  onClose,
  exercises,
  onPick,
  onCreated,
  multi = true,
  online = true,
  title = "Übung hinzufügen",
}: {
  open: boolean;
  onClose: () => void;
  exercises: Exercise[];
  onPick: (picked: Exercise[]) => void;
  onCreated?: (ex: Exercise) => void;
  multi?: boolean;
  title?: string;
  online?: boolean;
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => filterExercises(exercises, q, muscle, equipment), [exercises, q, muscle, equipment]);

  function close() {
    setSelected([]);
    setCreating(false);
    onClose();
  }

  function toggle(ex: Exercise) {
    if (!multi) {
      onPick([ex]);
      close();
      return;
    }
    setSelected((s) => (s.includes(ex.id) ? s.filter((x) => x !== ex.id) : [...s, ex.id]));
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={creating ? "Neue Übung" : title}
      className="md:max-w-xl"
      footer={
        !creating && multi ? (
          <Button
            size="lg"
            className="w-full"
            disabled={selected.length === 0}
            onClick={() => {
              const byId = new Map(exercises.map((e) => [e.id, e]));
              onPick(selected.map((id) => byId.get(id)!).filter(Boolean));
              close();
            }}
          >
            {selected.length ? `${selected.length} Übung${selected.length > 1 ? "en" : ""} hinzufügen` : "Übungen auswählen"}
          </Button>
        ) : undefined
      }
    >
      {creating ? (
        <ExerciseForm
          submitLabel="Übung anlegen"
          onSaved={(ex) => {
            onCreated?.(ex);
            if (multi) {
              setSelected((s) => [...s, ex.id]);
              setCreating(false);
            } else {
              onPick([ex]);
              close();
            }
          }}
        />
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Übung suchen …"
              className="h-12 w-full rounded-2xl border border-line bg-surface-2 pl-11 pr-4 text-[15px] placeholder:text-subtle focus:border-accent/60 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={muscle} onChange={(e) => setMuscle(e.target.value)} className="h-10 text-sm">
              <option value="">Alle Muskeln</option>
              {MUSCLE_KEYS.map((m) => (
                <option key={m} value={m}>
                  {muscleLabel(m)}
                </option>
              ))}
            </Select>
            <Select value={equipment} onChange={(e) => setEquipment(e.target.value)} className="h-10 text-sm">
              <option value="">Alle Typen</option>
              {EQUIPMENT_KEYS.map((k) => (
                <option key={k} value={k}>
                  {equipmentLabel(k)}
                </option>
              ))}
            </Select>
          </div>
          {online && (
            <button type="button" onClick={() => setCreating(true)} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-line p-3 text-left text-sm text-muted hover:text-fg">
              <Plus className="h-4 w-4 text-accent" /> Eigene Übung erstellen
            </button>
          )}
          <ul className="space-y-1.5">
            {filtered.map((ex) => {
              const active = selected.includes(ex.id);
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    onClick={() => toggle(ex)}
                    className={cn("flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition", active ? "border-accent/50 bg-accent/10" : "border-transparent bg-surface-2 hover:bg-surface-3")}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{ex.name}</p>
                      <p className="text-xs text-muted">
                        {muscleLabel(ex.primary_muscle)} · {equipmentLabel(ex.equipment)}
                        {ex.user_id ? " · Eigene" : ""}
                      </p>
                    </div>
                    <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-lg border", active ? "border-accent bg-accent text-accent-fg" : "border-line")}>{active && <Check className="h-4 w-4" />}</span>
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && <li className="py-8 text-center text-sm text-muted">Keine Übung gefunden.</li>}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
