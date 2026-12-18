/**
 * Kraft-Tagebuch: führt automatisch erfasste Trainingssätze und manuelle
 * Einträge pro Übung/Maschine zu einer chronologischen Liste zusammen.
 * Reine Funktionen – dadurch ohne Datenbank testbar.
 */
import { toISODate } from "@/lib/utils";

export interface FactLike {
  session_id: string | null;
  exercise_id: string | null;
  started_at: string | null;
  weight: number | string | null;
  reps: number | string | null;
  is_warmup: boolean | null;
}

export interface LogLike {
  id: string;
  exercise_id: string;
  date: string;
  weight: number | string;
  reps: number | null;
  note: string | null;
}

export interface DiaryEntry {
  /** Eindeutiger Schlüssel (Session- oder Eintrags-ID). */
  key: string;
  source: "training" | "manuell";
  /** Lokales Datum yyyy-mm-dd */
  date: string;
  /** Zeitpunkt zum Sortieren (ms) */
  at: number;
  /** Bester Satz: höchstes Gewicht, bei Gleichstand meiste Wiederholungen */
  weight: number;
  reps: number | null;
  /** Alle Arbeitssätze dieses Trainings (nur bei source = training) */
  sets: { weight: number; reps: number }[];
  sessionId?: string;
  logId?: string;
  note?: string | null;
}

/** Tagebuch einer Übung, neuester Eintrag zuerst. */
export function buildDiary(facts: FactLike[], logs: LogLike[]): DiaryEntry[] {
  const bySession = new Map<string, DiaryEntry>();
  for (const f of facts) {
    if (f.is_warmup || !f.session_id || !f.started_at) continue;
    const w = Number(f.weight);
    const r = Number(f.reps);
    if (!Number.isFinite(w) || !Number.isFinite(r)) continue;
    let e = bySession.get(f.session_id);
    if (!e) {
      const at = new Date(f.started_at).getTime();
      e = { key: f.session_id, source: "training", date: toISODate(new Date(at)), at, weight: w, reps: r, sets: [], sessionId: f.session_id };
      bySession.set(f.session_id, e);
    }
    e.sets.push({ weight: w, reps: r });
    if (w > e.weight || (w === e.weight && r > (e.reps ?? 0))) {
      e.weight = w;
      e.reps = r;
    }
  }
  const manual: DiaryEntry[] = logs.map((l) => {
    const [y, m, d] = l.date.split("-").map(Number);
    return {
      key: l.id,
      source: "manuell",
      date: l.date,
      // Mittags einsortieren: am selben Tag steht ein manueller Eintrag nach einem Morgentraining
      at: new Date(y, m - 1, d, 12).getTime(),
      weight: Number(l.weight),
      reps: l.reps,
      sets: [],
      logId: l.id,
      note: l.note,
    };
  });
  return [...bySession.values(), ...manual].sort((a, b) => b.at - a.at);
}

export interface StrengthSummary {
  current: DiaryEntry;
  previous: DiaryEntry | null;
  /** Veränderung des Gewichts gegenüber dem vorherigen Eintrag */
  delta: number | null;
  best: DiaryEntry;
  count: number;
}

export function summarize(diary: DiaryEntry[]): StrengthSummary | null {
  if (diary.length === 0) return null;
  const [current, previous = null] = diary;
  const best = diary.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a));
  return { current, previous, delta: previous ? Math.round((current.weight - previous.weight) * 100) / 100 : null, best, count: diary.length };
}

export interface OverviewRow {
  exerciseId: string;
  name: string;
  machineNote: string | null;
  summary: StrengthSummary | null;
}

/**
 * Übersicht aller Übungen mit Daten (Training, Eintrag oder Notiz),
 * zuletzt benutzte zuerst.
 */
export function buildOverview(
  exercises: { id: string; name: string }[],
  facts: FactLike[],
  logs: LogLike[],
  notes: Record<string, { note: string | null }>,
): OverviewRow[] {
  const factsBy = new Map<string, FactLike[]>();
  for (const f of facts) if (f.exercise_id) factsBy.set(f.exercise_id, [...(factsBy.get(f.exercise_id) ?? []), f]);
  const logsBy = new Map<string, LogLike[]>();
  for (const l of logs) logsBy.set(l.exercise_id, [...(logsBy.get(l.exercise_id) ?? []), l]);

  const rows: OverviewRow[] = [];
  for (const ex of exercises) {
    const f = factsBy.get(ex.id) ?? [];
    const l = logsBy.get(ex.id) ?? [];
    const note = notes[ex.id]?.note ?? null;
    if (f.length === 0 && l.length === 0 && !note) continue;
    rows.push({ exerciseId: ex.id, name: ex.name, machineNote: note, summary: summarize(buildDiary(f, l)) });
  }
  return rows.sort((a, b) => (b.summary?.current.at ?? 0) - (a.summary?.current.at ?? 0) || a.name.localeCompare(b.name, "de"));
}
