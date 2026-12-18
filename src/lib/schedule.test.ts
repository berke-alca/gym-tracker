import { describe, expect, it } from "vitest";
import { plannedFor, weekdayIndex } from "./schedule";

const schedule = [
  { weekday: 0, type: "training" as const, planId: "push" },
  { weekday: 2, type: "ruhetag" as const, planId: null },
];

describe("Feste Trainingstage", () => {
  it("rechnet Wochentage ab Montag", () => {
    expect(weekdayIndex("2026-12-14")).toBe(0); // Montag
    expect(weekdayIndex("2026-12-20")).toBe(6); // Sonntag
  });

  it("zeigt den Wochenplan für heute und die Zukunft, nicht für die Vergangenheit", () => {
    expect(plannedFor("2026-12-21", [], schedule, "2026-12-18")).toEqual([{ type: "training", planId: "push", eventId: null }]);
    expect(plannedFor("2026-12-14", [], schedule, "2026-12-18")).toEqual([]);
    expect(plannedFor("2026-12-23", [], schedule, "2026-12-18")[0].type).toBe("ruhetag");
    expect(plannedFor("2026-12-22", [], schedule, "2026-12-18")).toEqual([]);
  });

  it("lässt einzelne Kalendereinträge vorgehen", () => {
    expect(plannedFor("2026-12-21", [{ id: "e1", type: "ruhetag", plan_id: null }], schedule, "2026-12-18")).toEqual([{ type: "ruhetag", planId: null, eventId: "e1" }]);
  });
});
