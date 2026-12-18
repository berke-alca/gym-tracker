/** Reine Rechenfunktionen rund um Sätze & Training (ohne Seiteneffekte, gut testbar). */

export interface SetLike {
  weight: number | null;
  reps: number | null;
  completed?: boolean;
  isWarmup?: boolean;
}

/** Geschätztes 1-Wiederholungs-Maximum nach Epley (nur 1–12 Wdh. sinnvoll). */
export function estimateOneRepMax(weight: number, reps: number): number | null {
  if (!weight || weight <= 0 || !reps || reps <= 0 || reps > 12) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 100) / 100;
}

export function setVolume(s: SetLike): number {
  return (s.weight ?? 0) * (s.reps ?? 0);
}

/** Volumen nur aus abgeschlossenen Arbeitssätzen (ohne Aufwärmsätze). */
export function totalVolume(sets: SetLike[]): number {
  return sets
    .filter((s) => s.completed !== false && !s.isWarmup)
    .reduce((sum, s) => sum + setVolume(s), 0);
}

export interface BestSet {
  weight: number;
  reps: number;
}

/** Bester Satz: höchstes Gewicht, bei Gleichstand mehr Wiederholungen. */
export function bestSet(sets: SetLike[]): BestSet | null {
  let best: BestSet | null = null;
  for (const s of sets) {
    if (s.completed === false || s.isWarmup) continue;
    const w = s.weight ?? 0;
    const r = s.reps ?? 0;
    if (r <= 0) continue;
    if (!best || w > best.weight || (w === best.weight && r > best.reps)) best = { weight: w, reps: r };
  }
  return best;
}

/** Prozentualer Fortschritt Richtung Ziel (0–100), berücksichtigt auch "abnehmen"-Ziele. */
export function goalProgress(start: number | null, current: number | null, target: number): number {
  if (current === null || current === undefined) return 0;
  if (start === null || start === undefined || start === target) {
    // Ohne Startwert: aufsteigendes Ziel annehmen
    if (target <= 0) return current <= target ? 100 : 0;
    return Math.max(0, Math.min(100, (current / target) * 100));
  }
  const total = target - start;
  const done = current - start;
  const pct = (done / total) * 100;
  return Math.max(0, Math.min(100, pct));
}

/** Gruppiert Datumswerte nach Wochenbeginn (Montag) – Ergebnis-Key "YYYY-MM-DD". */
export function weekKey(date: Date): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dd}`;
}

/** Bester Satz: höchstes Gewicht, bei Gleichstand meiste Wiederholungen. */
export function topSet<T extends { weight: number; reps: number }>(sets: T[]): T | null {
  if (sets.length === 0) return null;
  return sets.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a));
}
