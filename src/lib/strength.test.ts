import { describe, expect, it } from "vitest";
import { buildDiary, buildOverview, summarize } from "./strength";

const facts = [
  { session_id: "s1", exercise_id: "bench", started_at: "2026-12-01T17:00:00Z", weight: 20, reps: 15, is_warmup: true },
  { session_id: "s1", exercise_id: "bench", started_at: "2026-12-01T17:00:00Z", weight: 60, reps: 10, is_warmup: false },
  { session_id: "s1", exercise_id: "bench", started_at: "2026-12-01T17:00:00Z", weight: 60, reps: 8, is_warmup: false },
  { session_id: "s2", exercise_id: "bench", started_at: "2026-12-08T17:00:00Z", weight: "65", reps: "6", is_warmup: false },
];
const logs = [{ id: "l1", exercise_id: "bench", date: "2026-12-12", weight: 67.5, reps: 3, note: "neue Maschine" }];

describe("Kraft-Tagebuch", () => {
  it("fasst Trainings zu einem Eintrag mit bestem Satz zusammen und mischt manuelle Einträge chronologisch ein", () => {
    const d = buildDiary(facts, logs);
    expect(d.map((e) => [e.source, e.date, e.weight, e.reps])).toEqual([
      ["manuell", "2026-12-12", 67.5, 3],
      ["training", "2026-12-08", 65, 6],
      ["training", "2026-12-01", 60, 10],
    ]);
    expect(d[2].sets).toHaveLength(2); // Aufwärmsatz ausgelassen
  });

  it("berechnet aktuellen Stand, Veränderung und Bestwert", () => {
    const s = summarize(buildDiary(facts, logs))!;
    expect(s.current.weight).toBe(67.5);
    expect(s.delta).toBe(2.5);
    expect(s.best.weight).toBe(67.5);
    expect(s.count).toBe(3);
    expect(summarize([])).toBeNull();
  });

  it("zeigt in der Übersicht nur Übungen mit Daten, zuletzt benutzte zuerst", () => {
    const rows = buildOverview(
      [
        { id: "bench", name: "Bankdrücken" },
        { id: "press", name: "Beinpresse" },
        { id: "curl", name: "Bizepscurls" },
      ],
      facts,
      [...logs, { id: "l2", exercise_id: "press", date: "2026-12-15", weight: 140, reps: null, note: null }],
      { curl: { note: "Kabelzug 3" } },
    );
    expect(rows.map((r) => r.exerciseId)).toEqual(["press", "bench", "curl"]);
    expect(rows[2].summary).toBeNull();
    expect(rows[2].machineNote).toBe("Kabelzug 3");
  });
});
