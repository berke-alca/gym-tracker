import { describe, expect, it } from "vitest";
import { bestSet, estimateOneRepMax, goalProgress, totalVolume, weekKey } from "./calc";

describe("Berechnungen", () => {
  it("Epley-1RM", () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(60, 10)).toBe(80);
    expect(estimateOneRepMax(60, 15)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
  });

  it("Volumen ignoriert Aufwärm- und offene Sätze", () => {
    expect(
      totalVolume([
        { weight: 60, reps: 10 },
        { weight: 60, reps: 8, completed: true },
        { weight: 20, reps: 15, isWarmup: true },
        { weight: 80, reps: 5, completed: false },
      ]),
    ).toBe(1080);
  });

  it("bester Satz", () => {
    expect(bestSet([{ weight: 60, reps: 10 }, { weight: 65, reps: 5 }, { weight: 65, reps: 6 }])).toEqual({ weight: 65, reps: 6 });
    expect(bestSet([])).toBeNull();
  });

  it("Zielfortschritt auf- und absteigend", () => {
    expect(goalProgress(80, 90, 100)).toBe(50); // Bankdrücken 80 -> 100
    expect(goalProgress(90, 85, 80)).toBe(50); // Abnehmen 90 -> 80
    expect(goalProgress(null, 5, 10)).toBe(50);
    expect(goalProgress(80, 120, 100)).toBe(100);
    expect(goalProgress(80, null, 100)).toBe(0);
  });

  it("Wochenschlüssel beginnt am Montag", () => {
    expect(weekKey(new Date(2026, 11, 20))).toBe("2026-12-14"); // Sonntag
    expect(weekKey(new Date(2026, 11, 14))).toBe("2026-12-14"); // Montag
  });
});
