import { describe, expect, it } from "vitest";
import { createWorkout, elapsedSeconds, suggestedValues, toPayload, workoutReducer, type ActiveWorkout } from "./active";

const T0 = Date.UTC(2026, 11, 18, 17, 0, 0);

function bench(): ActiveWorkout {
  return createWorkout({
    name: "Push",
    planId: "plan-1",
    now: T0,
    exercises: [
      { exerciseId: "ex-bench", name: "Bankdrücken", primaryMuscle: "brust", targetSets: 3, targetReps: 10, targetWeight: 50, restSeconds: 90 },
      { exerciseId: "ex-fly", name: "Butterfly", primaryMuscle: "brust", targetSets: 2, targetReps: 12, targetWeight: null, restSeconds: 60 },
    ],
    last: { "ex-bench": { date: "2026-12-11T17:00:00Z", sets: [{ weight: 60, reps: 10 }, { weight: 60, reps: 8 }] } },
  });
}

describe("Live-Training", () => {
  it("übernimmt Werte des letzten Trainings, sonst die Planvorgabe", () => {
    const w = bench();
    const [b, f] = w.exercises;
    expect(b.sets.map((s) => [s.weight, s.reps])).toEqual([
      [60, 10],
      [60, 8],
      [60, 8], // dritter Satz: letzter Satz des Vortrainings
    ]);
    expect(f.sets.map((s) => [s.weight, s.reps])).toEqual([
      [null, 12],
      [null, 12],
    ]);
    expect(suggestedValues(f, 0)).toEqual({ weight: null, reps: 12 });
  });

  it("nutzt „Mein Gewicht“, wenn es keine Vorwerte gibt, und übernimmt Änderungen live", () => {
    const w = createWorkout({
      name: "Beine",
      planId: null,
      now: T0,
      exercises: [{ exerciseId: "ex-press", name: "Beinpresse", primaryMuscle: "quadrizeps", targetSets: 2, targetReps: 10, targetWeight: 80, restSeconds: 90, myWeight: 120, machineNote: "Sitz 5" }],
      last: {},
    });
    expect(w.exercises[0].sets.map((s) => s.weight)).toEqual([120, 120]);
    expect(w.exercises[0].machineNote).toBe("Sitz 5");

    let next = workoutReducer(w, { type: "toggleSet", exId: w.exercises[0].id, setId: w.exercises[0].sets[0].id, now: T0 });
    next = workoutReducer(next, { type: "updateSet", exId: w.exercises[0].id, setId: w.exercises[0].sets[1].id, patch: { weight: null } });
    next = workoutReducer(next, { type: "setMachineInfo", exerciseId: "ex-press", weight: 130, note: "Sitz 6" });
    const ex = next.exercises[0];
    expect(ex.myWeight).toBe(130);
    expect(ex.machineNote).toBe("Sitz 6");
    expect(ex.sets[0].weight).toBe(120); // abgehakter Satz bleibt
    expect(ex.sets[1].weight).toBe(130); // leerer offener Satz übernimmt
  });

  it("erzeugt eindeutige IDs für Training, Übungen und Sätze", () => {
    const w = bench();
    const ids = [w.id, ...w.exercises.map((e) => e.id), ...w.exercises.flatMap((e) => e.sets.map((s) => s.id))];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("Abhaken startet den Pausentimer und markiert die Übung bei allen Sätzen als fertig", () => {
    let w = bench();
    const ex = w.exercises[0];
    for (const s of ex.sets) w = workoutReducer(w, { type: "toggleSet", exId: ex.id, setId: s.id, now: T0 + 1000 });
    expect(w.rest).toMatchObject({ duration: 90, endsAt: T0 + 1000 + 90_000, label: "Bankdrücken" });
    expect(w.exercises[0].completed).toBe(true);
    // erneutes Tippen hebt Abhaken wieder auf
    w = workoutReducer(w, { type: "toggleSet", exId: ex.id, setId: ex.sets[0].id });
    expect(w.exercises[0].sets[0].completed).toBe(false);
  });

  it("füllt leere Felder beim Abhaken mit dem Vorschlag", () => {
    let w = bench();
    const ex = w.exercises[1];
    w = workoutReducer(w, { type: "toggleSet", exId: ex.id, setId: ex.sets[0].id });
    expect(w.exercises[1].sets[0]).toMatchObject({ weight: 0, reps: 12, completed: true });
  });

  it("Sätze hinzufügen übernimmt Werte des vorherigen Satzes, entfernen funktioniert", () => {
    let w = bench();
    const ex = w.exercises[0];
    w = workoutReducer(w, { type: "updateSet", exId: ex.id, setId: ex.sets[2].id, patch: { weight: 62.5, reps: 6 } });
    w = workoutReducer(w, { type: "addSet", exId: ex.id });
    expect(w.exercises[0].sets).toHaveLength(4);
    expect(w.exercises[0].sets[3]).toMatchObject({ weight: 62.5, reps: 6, completed: false });
    w = workoutReducer(w, { type: "removeSet", exId: ex.id, setId: w.exercises[0].sets[3].id });
    expect(w.exercises[0].sets).toHaveLength(3);
  });

  it("Übungen verschieben und entfernen", () => {
    let w = bench();
    const [a, b] = w.exercises;
    w = workoutReducer(w, { type: "moveExercise", exId: b.id, dir: -1 });
    expect(w.exercises.map((e) => e.id)).toEqual([b.id, a.id]);
    w = workoutReducer(w, { type: "moveExercise", exId: b.id, dir: -1 }); // Rand -> unverändert
    expect(w.exercises[0].id).toBe(b.id);
    w = workoutReducer(w, { type: "removeExercise", exId: a.id });
    expect(w.exercises).toHaveLength(1);
  });

  it("Pausieren hält die Trainingszeit an und verschiebt den Pausentimer", () => {
    let w = bench();
    w = workoutReducer(w, { type: "startRest", seconds: 60, label: "x", now: T0 + 60_000 });
    w = workoutReducer(w, { type: "pause", now: T0 + 120_000 });
    expect(elapsedSeconds(w, T0 + 999_000)).toBe(120);
    w = workoutReducer(w, { type: "resume", now: T0 + 420_000 }); // 5 Min. Pause
    expect(elapsedSeconds(w, T0 + 480_000)).toBe(180);
    expect(w.rest?.endsAt).toBe(T0 + 120_000 + 300_000);
  });

  it("toPayload speichert nur abgehakte Sätze und Übungen mit mind. einem Satz", () => {
    let w = bench();
    const ex = w.exercises[0];
    w = workoutReducer(w, { type: "toggleSet", exId: ex.id, setId: ex.sets[0].id });
    w = workoutReducer(w, { type: "updateSet", exId: ex.id, setId: ex.sets[1].id, patch: { isWarmup: true } });
    w = workoutReducer(w, { type: "toggleSet", exId: ex.id, setId: ex.sets[1].id });
    const p = toPayload(w, T0 + 3_600_000);
    expect(p.id).toBe(w.id);
    expect(p.plan_id).toBe("plan-1");
    expect(p.duration_seconds).toBe(3600);
    expect(p.exercises).toHaveLength(1);
    expect(p.exercises[0].sets).toEqual([
      { id: ex.sets[0].id, position: 0, weight: 60, reps: 10, completed: true, is_warmup: false },
      { id: ex.sets[1].id, position: 1, weight: 60, reps: 8, completed: true, is_warmup: true },
    ]);
    // gleicher Zustand -> gleiche IDs (Grundlage der Idempotenz)
    expect(toPayload(w, T0 + 3_600_000)).toEqual(p);
  });

  it("nachgetragenes Training nutzt feste Dauer und keinen Pausentimer", () => {
    let w = bench();
    const start = Date.UTC(2026, 11, 1, 18, 0);
    w = workoutReducer(w, { type: "setManual", startedAt: start, durationSeconds: 3000 });
    const ex = w.exercises[0];
    w = workoutReducer(w, { type: "toggleSet", exId: ex.id, setId: ex.sets[0].id });
    expect(w.rest).toBeNull();
    const p = toPayload(w);
    expect(p.started_at).toBe(new Date(start).toISOString());
    expect(p.ended_at).toBe(new Date(start + 3_000_000).toISOString());
    expect(p.duration_seconds).toBe(3000);
  });
});
