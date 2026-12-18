/**
 * Datenmodell & Zustandslogik des Live-Trainings.
 *
 * Das laufende Training lebt komplett im Browser (localStorage), damit es
 * einen Seiten-Reload, App-Wechsel oder Funkloch übersteht. Alle IDs
 * werden hier erzeugt – beim Speichern verwendet der Server genau diese
 * IDs. Deshalb kann ein Training beliebig oft gesendet werden, ohne dass
 * Duplikate entstehen (Idempotenz).
 */
import { uuid } from "@/lib/utils";

export interface ActiveSet {
  id: string;
  weight: number | null;
  reps: number | null;
  completed: boolean;
  isWarmup: boolean;
}

export interface LastSet {
  weight: number;
  reps: number;
}

export interface ActiveExercise {
  id: string;
  exerciseId: string | null;
  name: string;
  primaryMuscle: string;
  restSeconds: number;
  targetSets: number;
  targetReps: number | null;
  targetWeight: number | null;
  completed: boolean;
  notes: string;
  /** Sätze aus dem letzten Training dieser Übung (für die Anzeige). */
  lastSets: LastSet[];
  lastDate: string | null;
  /** Persönliches Arbeitsgewicht ("Mein Gewicht") für diese Übung/Maschine. */
  myWeight?: number | null;
  /** Persönliche Notiz, z. B. Sitzhöhe oder Maschinennummer. */
  machineNote?: string | null;
  sets: ActiveSet[];
}

export interface RestTimer {
  endsAt: number;
  duration: number;
  label: string;
}

export interface ActiveWorkout {
  version: 1;
  id: string;
  planId: string | null;
  name: string;
  startedAt: number;
  /** Zeitpunkt, an dem pausiert wurde (null = läuft). */
  pausedAt: number | null;
  /** Summe aller bisherigen Pausen in ms. */
  pausedTotalMs: number;
  notes: string;
  exercises: ActiveExercise[];
  rest: RestTimer | null;
  /** Nachgetragenes Training: feste Dauer statt Stoppuhr, kein Pausentimer. */
  manual?: { durationSeconds: number } | null;
}

export interface PlanExerciseInput {
  exerciseId: string;
  name: string;
  primaryMuscle: string;
  targetSets: number;
  targetReps: number | null;
  targetWeight: number | null;
  restSeconds: number;
  myWeight?: number | null;
  machineNote?: string | null;
}

export type MachineNoteMap = Record<string, { weight: number | null; note: string | null }>;

/** Planübungen → Eingaben für ein neues Training (inkl. persönlicher Maschinen-Infos). */
export function planInputs(
  planExercises: { exercise_id: string; exercise: { name: string; primary_muscle: string }; target_sets: number; target_reps: number | null; target_weight: number | null; rest_seconds: number }[],
  notes: MachineNoteMap = {},
): PlanExerciseInput[] {
  return planExercises.map((pe) => ({
    exerciseId: pe.exercise_id,
    name: pe.exercise.name,
    primaryMuscle: pe.exercise.primary_muscle,
    targetSets: pe.target_sets,
    targetReps: pe.target_reps,
    targetWeight: pe.target_weight,
    restSeconds: pe.rest_seconds,
    myWeight: notes[pe.exercise_id]?.weight ?? null,
    machineNote: notes[pe.exercise_id]?.note ?? null,
  }));
}

export type LastPerformanceMap = Record<string, { date: string; sets: LastSet[] }>;

/** Startwerte eines Satzes: zuerst letztes Training, dann "Mein Gewicht", dann Planvorgabe. */
export function suggestedValues(
  ex: Pick<ActiveExercise, "lastSets" | "targetReps" | "targetWeight" | "myWeight">,
  index: number,
): { weight: number | null; reps: number | null } {
  const last = ex.lastSets[index] ?? ex.lastSets[ex.lastSets.length - 1];
  if (last) return { weight: last.weight, reps: last.reps };
  return { weight: ex.myWeight ?? ex.targetWeight ?? null, reps: ex.targetReps ?? null };
}

export function createExercise(input: PlanExerciseInput, last?: { date: string; sets: LastSet[] }): ActiveExercise {
  const base: ActiveExercise = {
    id: uuid(),
    exerciseId: input.exerciseId,
    name: input.name,
    primaryMuscle: input.primaryMuscle,
    restSeconds: input.restSeconds,
    targetSets: Math.max(1, input.targetSets),
    targetReps: input.targetReps,
    targetWeight: input.targetWeight,
    completed: false,
    notes: "",
    lastSets: last?.sets ?? [],
    lastDate: last?.date ?? null,
    myWeight: input.myWeight ?? null,
    machineNote: input.machineNote ?? null,
    sets: [],
  };
  const count = Math.max(base.targetSets, 1);
  base.sets = Array.from({ length: count }, (_, i) => ({
    id: uuid(),
    ...suggestedValues(base, i),
    completed: false,
    isWarmup: false,
  }));
  return base;
}

export function createWorkout(opts: {
  name: string;
  planId: string | null;
  exercises: PlanExerciseInput[];
  last: LastPerformanceMap;
  now?: number;
}): ActiveWorkout {
  return {
    version: 1,
    id: uuid(),
    planId: opts.planId,
    name: opts.name,
    startedAt: opts.now ?? Date.now(),
    pausedAt: null,
    pausedTotalMs: 0,
    notes: "",
    exercises: opts.exercises.map((e) => createExercise(e, opts.last[e.exerciseId])),
    rest: null,
  };
}

// ---------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------
export type WorkoutAction =
  | { type: "updateSet"; exId: string; setId: string; patch: Partial<Omit<ActiveSet, "id">> }
  | { type: "toggleSet"; exId: string; setId: string; now?: number }
  | { type: "addSet"; exId: string }
  | { type: "removeSet"; exId: string; setId: string }
  | { type: "toggleExercise"; exId: string }
  | { type: "addExercise"; input: PlanExerciseInput; last?: { date: string; sets: LastSet[] } }
  | { type: "removeExercise"; exId: string }
  | { type: "moveExercise"; exId: string; dir: -1 | 1 }
  | { type: "setExerciseNotes"; exId: string; notes: string }
  | { type: "setNotes"; notes: string }
  | { type: "setMachineInfo"; exerciseId: string; weight: number | null; note: string | null }
  | { type: "setName"; name: string }
  | { type: "setManual"; startedAt: number; durationSeconds: number }
  | { type: "pause"; now?: number }
  | { type: "resume"; now?: number }
  | { type: "startRest"; seconds: number; label: string; now?: number }
  | { type: "adjustRest"; delta: number }
  | { type: "stopRest" };

function mapEx(w: ActiveWorkout, exId: string, fn: (e: ActiveExercise) => ActiveExercise): ActiveWorkout {
  return { ...w, exercises: w.exercises.map((e) => (e.id === exId ? fn(e) : e)) };
}

export function workoutReducer(w: ActiveWorkout, a: WorkoutAction): ActiveWorkout {
  switch (a.type) {
    case "updateSet":
      return mapEx(w, a.exId, (e) => ({
        ...e,
        sets: e.sets.map((s) => (s.id === a.setId ? { ...s, ...a.patch } : s)),
      }));

    case "toggleSet": {
      let restFor: ActiveExercise | null = null;
      const next = mapEx(w, a.exId, (e) => {
        const sets = e.sets.map((s, i) => {
          if (s.id !== a.setId) return s;
          if (s.completed) return { ...s, completed: false };
          // Leere Felder beim Abhaken mit Vorschlagswerten füllen
          const sug = suggestedValues(e, i);
          restFor = e;
          return {
            ...s,
            weight: s.weight ?? sug.weight ?? 0,
            reps: s.reps ?? sug.reps ?? 0,
            completed: true,
          };
        });
        const allDone = sets.length > 0 && sets.every((s) => s.completed);
        return { ...e, sets, completed: allDone ? true : e.completed && sets.some((s) => s.completed) };
      });
      const ex = restFor as ActiveExercise | null;
      if (ex && ex.restSeconds > 0 && !w.manual) {
        const now = a.now ?? Date.now();
        return { ...next, rest: { endsAt: now + ex.restSeconds * 1000, duration: ex.restSeconds, label: ex.name } };
      }
      return next;
    }

    case "addSet":
      return mapEx(w, a.exId, (e) => {
        const prev = e.sets[e.sets.length - 1];
        const sug = suggestedValues(e, e.sets.length);
        return {
          ...e,
          completed: false,
          sets: [
            ...e.sets,
            {
              id: uuid(),
              weight: prev?.weight ?? sug.weight,
              reps: prev?.reps ?? sug.reps,
              completed: false,
              isWarmup: false,
            },
          ],
        };
      });

    case "removeSet":
      return mapEx(w, a.exId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== a.setId) }));

    case "toggleExercise":
      return mapEx(w, a.exId, (e) => ({ ...e, completed: !e.completed }));

    case "addExercise":
      return { ...w, exercises: [...w.exercises, createExercise(a.input, a.last)] };

    case "removeExercise":
      return { ...w, exercises: w.exercises.filter((e) => e.id !== a.exId) };

    case "moveExercise": {
      const idx = w.exercises.findIndex((e) => e.id === a.exId);
      const target = idx + a.dir;
      if (idx < 0 || target < 0 || target >= w.exercises.length) return w;
      const list = [...w.exercises];
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...w, exercises: list };
    }

    case "setExerciseNotes":
      return mapEx(w, a.exId, (e) => ({ ...e, notes: a.notes }));

    case "setNotes":
      return { ...w, notes: a.notes };

    case "setMachineInfo":
      // Gilt für jede Instanz der Übung im Training. Ohne Vorwerte aus dem
      // letzten Training übernehmen offene, noch leere Sätze das neue Gewicht.
      return {
        ...w,
        exercises: w.exercises.map((e) =>
          e.exerciseId !== a.exerciseId
            ? e
            : {
                ...e,
                myWeight: a.weight,
                machineNote: a.note,
                sets:
                  e.lastSets.length === 0 && a.weight !== null
                    ? e.sets.map((s) => (s.completed || s.weight !== null ? s : { ...s, weight: a.weight }))
                    : e.sets,
              },
        ),
      };

    case "setName":
      return { ...w, name: a.name };

    case "setManual":
      return { ...w, startedAt: a.startedAt, manual: { durationSeconds: Math.max(0, Math.min(86400, a.durationSeconds)) } };

    case "pause":
      if (w.pausedAt) return w;
      return { ...w, pausedAt: a.now ?? Date.now() };

    case "resume": {
      if (!w.pausedAt) return w;
      const now = a.now ?? Date.now();
      const pausedFor = now - w.pausedAt;
      return {
        ...w,
        pausedAt: null,
        pausedTotalMs: w.pausedTotalMs + pausedFor,
        // Pausentimer um die Pausendauer verschieben
        rest: w.rest ? { ...w.rest, endsAt: w.rest.endsAt + pausedFor } : null,
      };
    }

    case "startRest": {
      const now = a.now ?? Date.now();
      return { ...w, rest: { endsAt: now + a.seconds * 1000, duration: a.seconds, label: a.label } };
    }

    case "adjustRest":
      if (!w.rest) return w;
      return {
        ...w,
        rest: { ...w.rest, endsAt: w.rest.endsAt + a.delta * 1000, duration: Math.max(0, w.rest.duration + a.delta) },
      };

    case "stopRest":
      return { ...w, rest: null };
  }
}

/** Reine Trainingszeit in Sekunden (ohne Pausen). */
export function elapsedSeconds(w: ActiveWorkout, now = Date.now()): number {
  if (w.manual) return w.manual.durationSeconds;
  const end = w.pausedAt ?? now;
  return Math.max(0, Math.floor((end - w.startedAt - w.pausedTotalMs) / 1000));
}

export function completedSetCount(w: ActiveWorkout): number {
  return w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0);
}

export function totalSetCount(w: ActiveWorkout): number {
  return w.exercises.reduce((n, e) => n + e.sets.length, 0);
}

// ---------------------------------------------------------------------
// Payload für save_workout
// ---------------------------------------------------------------------
export interface WorkoutPayload {
  id: string;
  plan_id: string | null;
  name: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  notes: string | null;
  exercises: {
    id: string;
    exercise_id: string | null;
    exercise_name: string;
    primary_muscle: string;
    position: number;
    completed: boolean;
    notes: string | null;
    sets: { id: string; position: number; weight: number; reps: number; completed: boolean; is_warmup: boolean }[];
  }[];
}

/**
 * Wandelt das Live-Training in das Format für die Datenbank um.
 * Nur abgehakte Sätze werden gespeichert; Übungen ohne abgehakten Satz
 * werden weggelassen.
 */
export function toPayload(w: ActiveWorkout, now = Date.now()): WorkoutPayload {
  const endedAt = w.manual ? w.startedAt + w.manual.durationSeconds * 1000 : (w.pausedAt ?? now);
  const exercises = w.exercises
    .map((e) => ({ e, done: e.sets.filter((s) => s.completed) }))
    .filter(({ done }) => done.length > 0)
    .map(({ e, done }, position) => ({
      id: e.id,
      exercise_id: e.exerciseId,
      exercise_name: e.name,
      primary_muscle: e.primaryMuscle,
      position,
      completed: e.completed || done.length === e.sets.length,
      notes: e.notes.trim() || null,
      sets: done.map((s, i) => ({
        id: s.id,
        position: i,
        weight: Math.max(0, s.weight ?? 0),
        reps: Math.max(0, Math.round(s.reps ?? 0)),
        completed: true,
        is_warmup: s.isWarmup,
      })),
    }));
  return {
    id: w.id,
    plan_id: w.planId,
    name: w.name.trim() || "Training",
    started_at: new Date(w.startedAt).toISOString(),
    ended_at: new Date(Math.max(endedAt, w.startedAt)).toISOString(),
    duration_seconds: elapsedSeconds(w, now),
    notes: w.notes.trim() || null,
    exercises,
  };
}
