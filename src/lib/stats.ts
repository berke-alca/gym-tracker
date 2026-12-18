/**
 * Auswertungen für Statistik- und Muskelgruppen-Seite.
 * Reine Funktionen auf Basis der flachen Satz-Liste (workout_set_facts).
 */
import { estimateOneRepMax, weekKey } from "@/lib/workout/calc";

export interface Fact {
  session_id: string | null;
  started_at: string | null;
  exercise_id: string | null;
  exercise_name: string | null;
  primary_muscle: string | null;
  secondary_muscles: string[] | null;
  weight: number | null;
  reps: number | null;
  is_warmup: boolean | null;
}

export type Bucket = "woche" | "monat";

export function bucketKey(date: Date, bucket: Bucket): string {
  return bucket === "woche" ? weekKey(date) : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Leere Buckets zwischen from und to erzeugen, damit Lücken als 0 sichtbar sind. */
export function emptyBuckets(from: Date, to: Date, bucket: Bucket): Map<string, number> {
  const m = new Map<string, number>();
  const d = new Date(from);
  let guard = 0;
  while (d <= to && guard++ < 600) {
    m.set(bucketKey(d, bucket), 0);
    if (bucket === "woche") d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1, 1);
  }
  m.set(bucketKey(to, bucket), m.get(bucketKey(to, bucket)) ?? 0);
  return m;
}

const work = (f: Fact) => !f.is_warmup && (f.reps ?? 0) > 0;

export interface SessionPoint {
  sessionId: string;
  date: string;
  maxWeight: number;
  e1rm: number | null;
  volume: number;
  maxReps: number;
  totalReps: number;
}

/** Kennzahlen einer Übung pro Trainingseinheit (chronologisch). */
export function exerciseSeries(facts: Fact[], exerciseId: string): SessionPoint[] {
  const m = new Map<string, SessionPoint>();
  for (const f of facts) {
    if (f.exercise_id !== exerciseId || !work(f) || !f.session_id || !f.started_at) continue;
    const w = Number(f.weight ?? 0);
    const r = Number(f.reps ?? 0);
    const p = m.get(f.session_id) ?? { sessionId: f.session_id, date: f.started_at, maxWeight: 0, e1rm: null, volume: 0, maxReps: 0, totalReps: 0 };
    p.maxWeight = Math.max(p.maxWeight, w);
    const e = estimateOneRepMax(w, r);
    if (e !== null) p.e1rm = Math.max(p.e1rm ?? 0, e);
    p.volume += w * r;
    p.maxReps = Math.max(p.maxReps, r);
    p.totalReps += r;
    m.set(f.session_id, p);
  }
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Kraftsteigerung je Übung: Veränderung des besten geschätzten 1RM (erste vs. letzte Einheit). */
export function strengthGains(facts: Fact[], minSessions = 2) {
  const ids = Array.from(new Set(facts.map((f) => f.exercise_id).filter(Boolean))) as string[];
  const out: { exerciseId: string; name: string; first: number; last: number; pct: number; sessions: number }[] = [];
  for (const id of ids) {
    const s = exerciseSeries(facts, id).filter((p) => p.e1rm !== null || p.maxWeight > 0);
    if (s.length < minSessions) continue;
    const val = (p: SessionPoint) => p.e1rm ?? p.maxWeight;
    const first = val(s[0]);
    const last = val(s[s.length - 1]);
    if (!first) continue;
    out.push({ exerciseId: id, name: facts.find((f) => f.exercise_id === id)?.exercise_name ?? "", first, last, pct: ((last - first) / first) * 100, sessions: s.length });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

export interface MuscleStat {
  muscle: string;
  lastTrained: string | null;
  sets: number; // Arbeitssätze (sekundär = 0,5)
  setsPerWeek: number;
  volume: number;
  sessions: number;
  sessionsPerWeek: number;
}

/** Trainingsverteilung auf Muskelgruppen. Sekundäre Muskeln zählen halb. */
export function muscleStats(facts: Fact[], muscles: string[], days: number): MuscleStat[] {
  const weeks = Math.max(1, days / 7);
  const map = new Map<string, { last: string | null; sets: number; volume: number; sessions: Set<string> }>();
  for (const m of muscles) map.set(m, { last: null, sets: 0, volume: 0, sessions: new Set() });
  for (const f of facts) {
    if (!work(f) || !f.started_at) continue;
    const vol = Number(f.weight ?? 0) * Number(f.reps ?? 0);
    const add = (muscle: string | null | undefined, factor: number) => {
      if (!muscle) return;
      const s = map.get(muscle);
      if (!s) return;
      s.sets += factor;
      s.volume += vol * factor;
      if (f.session_id) s.sessions.add(f.session_id);
      if (!s.last || f.started_at! > s.last) s.last = f.started_at;
    };
    add(f.primary_muscle, 1);
    for (const sm of f.secondary_muscles ?? []) if (sm !== f.primary_muscle) add(sm, 0.5);
  }
  return muscles.map((m) => {
    const s = map.get(m)!;
    return {
      muscle: m,
      lastTrained: s.last,
      sets: s.sets,
      setsPerWeek: Math.round((s.sets / weeks) * 10) / 10,
      volume: Math.round(s.volume),
      sessions: s.sessions.size,
      sessionsPerWeek: Math.round((s.sessions.size / weeks) * 10) / 10,
    };
  });
}

/** Tage seit dem letzten Training (null = nie). */
export function daysSince(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}
