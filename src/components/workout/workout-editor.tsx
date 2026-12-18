"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { Exercise, MachineNotes } from "@/lib/api";
import * as api from "@/lib/api";
import type { ActiveWorkout, WorkoutAction } from "@/lib/workout/active";
import { ExercisePicker } from "@/components/exercises/exercise-picker";
import { ExerciseCard } from "./exercise-card";

/** Liste aller Übungen eines (laufenden oder nachgetragenen) Trainings. */
export function WorkoutEditor({
  workout,
  dispatch,
  exercises,
  online,
  defaultRest,
  machineNotes = {},
}: {
  workout: ActiveWorkout;
  dispatch: (a: WorkoutAction) => void;
  exercises: Exercise[];
  online: boolean;
  defaultRest: number;
  machineNotes?: MachineNotes;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [extra, setExtra] = useState<Exercise[]>([]);

  async function add(list: Exercise[]) {
    let last: Awaited<ReturnType<typeof api.lastPerformance>> = {};
    if (online) {
      try {
        last = await api.lastPerformance(list.map((e) => e.id));
      } catch {
        /* offline -> ohne Vorwerte */
      }
    }
    for (const ex of list) {
      dispatch({
        type: "addExercise",
        input: { exerciseId: ex.id, name: ex.name, primaryMuscle: ex.primary_muscle, targetSets: 3, targetReps: null, targetWeight: null, restSeconds: defaultRest, myWeight: machineNotes[ex.id]?.weight ?? null, machineNote: machineNotes[ex.id]?.note ?? null },
        last: last[ex.id],
      });
    }
  }

  return (
    <div className="space-y-4">
      {workout.exercises.map((ex, i) => (
        <ExerciseCard key={ex.id} ex={ex} index={i} count={workout.exercises.length} dispatch={dispatch} />
      ))}
      <button type="button" onClick={() => setPickerOpen(true)} className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-card)] border border-dashed border-line py-5 text-sm font-semibold text-muted transition hover:border-accent/40 hover:text-fg">
        <Plus className="h-5 w-5 text-accent" /> Übung hinzufügen
      </button>
      <ExercisePicker open={pickerOpen} onClose={() => setPickerOpen(false)} exercises={[...exercises, ...extra]} onPick={add} onCreated={(e) => setExtra((x) => [...x, e])} online={online} />
    </div>
  );
}
