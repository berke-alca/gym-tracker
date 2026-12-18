import type { CurrentRecord, Goal, WeightEntry } from "@/lib/api";
import { goalProgress } from "@/lib/workout/calc";
import { GOAL_TYPES, type GoalType } from "@/lib/constants";
import { startOfMonth, startOfWeek } from "@/lib/utils";

export interface GoalContext {
  weights: Pick<WeightEntry, "date" | "weight">[];
  records: Pick<CurrentRecord, "exercise_id" | "record_type" | "value">[];
  sessionDates: string[]; // ISO-Zeitstempel der Trainings
  now?: Date;
}

export interface GoalStatus {
  current: number | null;
  progress: number;
  reached: boolean;
  unit: string;
}

/** Ermittelt den aktuellen Wert eines Ziels automatisch aus den Trainingsdaten. */
export function evaluateGoal(goal: Pick<Goal, "goal_type" | "exercise_id" | "target_value" | "start_value" | "current_value" | "unit" | "achieved_at">, ctx: GoalContext): GoalStatus {
  const now = ctx.now ?? new Date();
  const type = goal.goal_type as GoalType;
  let current: number | null = null;

  switch (type) {
    case "koerpergewicht": {
      const sorted = [...ctx.weights].sort((a, b) => a.date.localeCompare(b.date));
      current = sorted.length ? Number(sorted[sorted.length - 1].weight) : null;
      break;
    }
    case "uebung_gewicht": {
      const r = ctx.records.find((x) => x.exercise_id === goal.exercise_id && x.record_type === "max_gewicht");
      current = r?.value ?? null;
      break;
    }
    case "uebung_wiederholungen": {
      const r = ctx.records.find((x) => x.exercise_id === goal.exercise_id && x.record_type === "max_wiederholungen");
      current = r?.value ?? null;
      break;
    }
    case "trainings_pro_monat": {
      const from = startOfMonth(now).getTime();
      current = ctx.sessionDates.filter((d) => new Date(d).getTime() >= from).length;
      break;
    }
    case "trainings_pro_woche": {
      const from = startOfWeek(now).getTime();
      current = ctx.sessionDates.filter((d) => new Date(d).getTime() >= from).length;
      break;
    }
    case "individuell":
      current = goal.current_value ?? null;
      break;
  }

  const target = Number(goal.target_value);
  const start = goal.start_value === null ? null : Number(goal.start_value);
  const decreasing = start !== null && target < start;
  const reached = !!goal.achieved_at || (current !== null && (decreasing ? current <= target : current >= target));
  const progress = reached ? 100 : goalProgress(start, current, target);
  const unit = goal.unit || GOAL_TYPES[type]?.unit || "";
  return { current, progress, reached, unit };
}
