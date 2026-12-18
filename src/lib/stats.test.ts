import { describe, expect, it } from "vitest";
import { daysSince, exerciseSeries, muscleStats, strengthGains, type Fact } from "./stats";
import { evaluateGoal } from "./goals";

const f = (session: string, date: string, ex: string, w: number, r: number, muscle = "brust", secondary: string[] = ["trizeps"]): Fact => ({
  session_id: session,
  started_at: date,
  exercise_id: ex,
  exercise_name: ex,
  primary_muscle: muscle,
  secondary_muscles: secondary,
  weight: w,
  reps: r,
  is_warmup: false,
});

const facts: Fact[] = [
  f("s1", "2026-12-01T10:00:00Z", "bank", 60, 10),
  f("s1", "2026-12-01T10:00:00Z", "bank", 60, 8),
  f("s2", "2026-12-08T10:00:00Z", "bank", 65, 8),
  f("s2", "2026-12-08T10:00:00Z", "squat", 100, 5, "quadrizeps", ["gesaess"]),
];

describe("Statistik", () => {
  it("Übungsverlauf pro Einheit", () => {
    const s = exerciseSeries(facts, "bank");
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ maxWeight: 60, e1rm: 80, volume: 1080, maxReps: 10, totalReps: 18 });
    expect(s[1].maxWeight).toBe(65);
  });

  it("Kraftsteigerung in Prozent", () => {
    const g = strengthGains(facts);
    expect(g).toHaveLength(1);
    expect(g[0].exerciseId).toBe("bank");
    expect(g[0].pct).toBeCloseTo(((65 * (1 + 8 / 30) - 80) / 80) * 100, 1);
  });

  it("Muskelgruppen: sekundäre zählen halb", () => {
    const m = muscleStats(facts, ["brust", "trizeps", "quadrizeps", "waden"], 14);
    const by = Object.fromEntries(m.map((x) => [x.muscle, x]));
    expect(by.brust.sets).toBe(3);
    expect(by.trizeps.sets).toBe(1.5);
    expect(by.brust.setsPerWeek).toBe(1.5);
    expect(by.quadrizeps.lastTrained).toBe("2026-12-08T10:00:00Z");
    expect(by.waden.lastTrained).toBeNull();
  });

  it("Tage seit", () => {
    expect(daysSince("2026-12-15T10:00:00Z", new Date(2026, 11, 18, 12))).toBe(3);
    expect(daysSince(null)).toBeNull();
  });

  it("Ziele werden automatisch ausgewertet", () => {
    const ctx = {
      weights: [{ date: "2026-12-01", weight: 85 }, { date: "2026-12-15", weight: 83 }],
      records: [{ exercise_id: "bank", record_type: "max_gewicht", value: 90 }],
      sessionDates: ["2026-12-02T10:00:00Z", "2026-12-10T10:00:00Z", "2026-11-28T10:00:00Z"],
      now: new Date(2026, 11, 18),
    };
    const base = { start_value: null, current_value: null, unit: null, achieved_at: null, exercise_id: null };
    expect(evaluateGoal({ ...base, goal_type: "koerpergewicht", target_value: 80, start_value: 86 }, ctx)).toMatchObject({ current: 83, reached: false, progress: 50 });
    expect(evaluateGoal({ ...base, goal_type: "uebung_gewicht", exercise_id: "bank", target_value: 100, start_value: 80 }, ctx)).toMatchObject({ current: 90, progress: 50 });
    expect(evaluateGoal({ ...base, goal_type: "trainings_pro_monat", target_value: 2 }, ctx)).toMatchObject({ current: 2, reached: true, progress: 100 });
  });
});
