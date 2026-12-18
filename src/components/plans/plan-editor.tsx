"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Wand2 } from "lucide-react";
import * as api from "@/lib/api";
import { PLAN_COLORS, PLAN_COLOR_KEYS, muscleLabel } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { MusclePicker } from "@/components/exercises/muscle-chips";
import { ExercisePicker } from "@/components/exercises/exercise-picker";
import { PLAN_TEMPLATES } from "@/lib/plan-templates";
import { cn, errorMessage } from "@/lib/utils";
import { NumberInput } from "@/components/ui/number-input";

interface Row extends api.PlanExerciseDraft {
  key: string;
  exercise: api.Exercise;
}

function NumberCell({ label, value, onChange, suffix, decimal = false, fallback = null, max = 1000 }: { label: string; value: number | null; onChange: (v: number | null) => void; suffix?: string; decimal?: boolean; fallback?: number | null; max?: number }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-subtle">{label}</span>
      <div className="relative">
        <NumberInput
          value={value}
          decimal={decimal}
          max={max}
          emptyFallback={fallback}
          onChange={onChange}
          className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-center text-base tabular-nums focus:border-accent/60 focus:outline-none"
        />
        {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-subtle">{suffix}</span>}
      </div>
    </label>
  );
}

/** Editor für Trainingspläne: Name, Farbe, Muskelgruppen, Übungen inkl. Reihenfolge und Zielwerten. */
export function PlanEditor({ initial, exercises: allExercises, defaultRest, onSaved }: { initial?: api.PlanWithExercises; exercises: api.Exercise[]; defaultRest: number; onSaved: (id: string) => void }) {
  const [exercises, setExercises] = useState(allExercises);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [color, setColor] = useState(initial?.color ?? "lime");
  const [muscles, setMuscles] = useState<string[]>(initial?.muscle_groups ?? []);
  const [musclesTouched, setMusclesTouched] = useState(!!initial);
  const [rows, setRows] = useState<Row[]>(
    () =>
      initial?.plan_exercises.map((pe) => ({
        key: pe.id,
        id: pe.id,
        exercise_id: pe.exercise_id,
        exercise: pe.exercise,
        target_sets: pe.target_sets,
        target_reps: pe.target_reps,
        target_weight: pe.target_weight,
        rest_seconds: pe.rest_seconds,
        notes: pe.notes,
      })) ?? [],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Muskelgruppen automatisch aus den Übungen ableiten, bis der Nutzer selbst wählt
  const autoMuscles = useMemo(() => Array.from(new Set(rows.map((r) => r.exercise.primary_muscle))), [rows]);
  const shownMuscles = musclesTouched ? muscles : autoMuscles;

  function update(key: string, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function move(idx: number, dir: -1 | 1) {
    setRows((rs) => {
      const t = idx + dir;
      if (t < 0 || t >= rs.length) return rs;
      const copy = [...rs];
      [copy[idx], copy[t]] = [copy[t], copy[idx]];
      return copy;
    });
  }

  function addExercises(list: api.Exercise[]) {
    setRows((rs) => [
      ...rs,
      ...list.map((ex) => ({ key: crypto.randomUUID(), exercise_id: ex.id, exercise: ex, target_sets: 3, target_reps: 10, target_weight: null, rest_seconds: defaultRest, notes: null })),
    ]);
  }

  function applyTemplate(key: string) {
    const t = PLAN_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    const byName = new Map(exercises.map((e) => [e.name.toLowerCase(), e]));
    setName((n) => n || t.name);
    setDescription((d) => d || t.description);
    setColor(t.color);
    setRows(
      t.exercises
        .map((te) => ({ te, ex: byName.get(te.name.toLowerCase()) }))
        .filter((x): x is { te: (typeof t.exercises)[number]; ex: api.Exercise } => !!x.ex)
        .map(({ te, ex }) => ({ key: crypto.randomUUID(), exercise_id: ex.id, exercise: ex, target_sets: te.sets, target_reps: te.reps, target_weight: null, rest_seconds: te.rest, notes: null })),
    );
  }

  async function save() {
    if (!name.trim()) return setError("Bitte gib dem Training einen Namen.");
    for (const r of rows) {
      if (r.target_sets < 1 || r.target_sets > 20) return setError(`${r.exercise.name}: Sätze müssen zwischen 1 und 20 liegen.`);
      if (r.target_reps < 1 || r.target_reps > 100) return setError(`${r.exercise.name}: Wiederholungen müssen zwischen 1 und 100 liegen.`);
      if (r.target_weight !== null && (r.target_weight < 0 || r.target_weight > 1000)) return setError(`${r.exercise.name}: Ungültiges Zielgewicht.`);
      if (r.rest_seconds < 0 || r.rest_seconds > 900) return setError(`${r.exercise.name}: Pause muss zwischen 0 und 900 Sekunden liegen.`);
    }
    setSaving(true);
    setError(null);
    try {
      const id = await api.savePlan(
        {
          name,
          description,
          color,
          muscle_groups: shownMuscles,
          exercises: rows.map(({ id, exercise_id, target_sets, target_reps, target_weight, rest_seconds, notes }) => ({ id, exercise_id, target_sets, target_reps, target_weight, rest_seconds, notes })),
        },
        initial?.id,
      );
      onSaved(id);
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {!initial && (
        <Card className="p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Wand2 className="h-4 w-4 text-accent" /> Vorlage verwenden
          </p>
          <div className="flex flex-wrap gap-2">
            {PLAN_TEMPLATES.map((t) => (
              <button key={t.key} type="button" onClick={() => applyTemplate(t.key)} className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-medium hover:border-accent/40">
                {t.name}
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card className="space-y-4 p-5">
        <Input label="Name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Push, Beine, Oberkörper" />
        <Field label="Farbe">
          <div className="flex flex-wrap gap-2">
            {PLAN_COLOR_KEYS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={PLAN_COLORS[c].label}
                className={cn("grid h-9 w-9 place-items-center rounded-xl bg-surface-2 ring-2 transition", color === c ? "ring-fg/70" : "ring-transparent")}
              >
                <span className={cn("h-4 w-4 rounded-full", PLAN_COLORS[c].dot)} />
              </button>
            ))}
          </div>
        </Field>
        <details className="group rounded-2xl bg-surface-2/60 px-4 py-3">
          <summary className="cursor-pointer list-none text-[15px] font-medium text-muted group-open:mb-3">Beschreibung & Muskelgruppen (optional)</summary>
          <div className="space-y-4">
        <Textarea label="Beschreibung" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" placeholder="Optional" />
        <Field label="Muskelgruppen" hint={musclesTouched ? undefined : "Werden automatisch aus den Übungen abgeleitet – tippe, um selbst zu wählen."}>
          <MusclePicker
            value={shownMuscles}
            onChange={(v) => {
              setMusclesTouched(true);
              setMuscles(v);
            }}
          />
        </Field>
          </div>
        </details>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Übungen ({rows.length})</h2>
        <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
          <Plus className="h-4 w-4" /> Hinzufügen
        </Button>
      </div>

      {rows.length === 0 && (
        <button type="button" onClick={() => setPickerOpen(true)} className="w-full rounded-[var(--radius-card)] border border-dashed border-line p-8 text-center text-sm text-muted hover:text-fg">
          Noch keine Übungen – tippe hier, um welche hinzuzufügen.
        </button>
      )}

      <ol className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key} className="animate-fade-in">
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-xs font-bold text-muted">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.exercise.name}</p>
                    <p className="text-xs text-muted">{muscleLabel(r.exercise.primary_muscle)}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Nach oben">
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Nach unten">
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="Entfernen">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                <NumberCell label="Sätze" value={r.target_sets} fallback={1} max={20} onChange={(v) => update(r.key, { target_sets: v ?? 1 })} />
                <NumberCell label="Wdh." value={r.target_reps} fallback={1} max={100} onChange={(v) => update(r.key, { target_reps: v ?? 1 })} />
                <NumberCell label="Gewicht" value={r.target_weight} decimal suffix="kg" onChange={(v) => update(r.key, { target_weight: v })} />
                <NumberCell label="Pause" value={r.rest_seconds} suffix="s" fallback={0} max={900} onChange={(v) => update(r.key, { rest_seconds: v ?? 0 })} />
              </div>
              <input
                value={r.notes ?? ""}
                maxLength={500}
                onChange={(e) => update(r.key, { notes: e.target.value })}
                placeholder="Notiz (optional), z. B. Sitzhöhe 4"
                className="mt-2 h-9 w-full rounded-xl border border-transparent bg-surface-2/60 px-3 text-xs placeholder:text-subtle focus:border-line focus:outline-none"
              />
            </Card>
          </li>
        ))}
      </ol>

      {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      <div className="sticky bottom-[calc(var(--safe-bottom)+5.5rem)] z-20 md:bottom-4">
        <Button size="lg" className="w-full" onClick={save} loading={saving}>
          Training speichern
        </Button>
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        exercises={exercises}
        onPick={addExercises}
        onCreated={(ex) => setExercises((l) => [...l, ex].sort((a, b) => a.name.localeCompare(b.name, "de")))}
      />
    </div>
  );
}
