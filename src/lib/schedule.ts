/**
 * Was ist an einem Tag geplant? Einzelne Kalendereinträge gehen vor,
 * sonst gilt der feste Wochenplan – aber nur für heute und die Zukunft.
 */
export interface PlannedItem {
  type: "training" | "ruhetag";
  planId: string | null;
  /** Kalendereintrag (null = aus dem festen Wochenplan) */
  eventId: string | null;
}

/** 0 = Montag … 6 = Sonntag */
export function weekdayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

export function plannedFor(
  isoDate: string,
  events: { id: string; type: string; plan_id: string | null }[],
  schedule: { weekday: number; type: "training" | "ruhetag"; planId: string | null }[],
  today: string,
): PlannedItem[] {
  if (events.length > 0) return events.map((e) => ({ type: e.type as PlannedItem["type"], planId: e.plan_id, eventId: e.id }));
  if (isoDate < today) return [];
  const s = schedule.find((x) => x.weekday === weekdayIndex(isoDate));
  return s ? [{ type: s.type, planId: s.planId, eventId: null }] : [];
}

export const WEEKDAY_NAMES = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
