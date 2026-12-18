"use client";

import { ACTIVE_WORKOUT_KEY } from "@/lib/offline/store";
import type { ActiveWorkout } from "./active";

const EVENT = "gt:active-workout";

export function loadActiveWorkout(): ActiveWorkout | null {
  try {
    const raw = localStorage.getItem(ACTIVE_WORKOUT_KEY);
    if (!raw) return null;
    const w = JSON.parse(raw) as ActiveWorkout;
    return w?.version === 1 && Array.isArray(w.exercises) ? w : null;
  } catch {
    return null;
  }
}

export function saveActiveWorkout(w: ActiveWorkout | null) {
  try {
    if (w) localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify(w));
    else localStorage.removeItem(ACTIVE_WORKOUT_KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* Speicher voll – Training läuft im Speicher weiter */
  }
}

export function subscribeActiveWorkout(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Schneller Snapshot-String für useSyncExternalStore. */
export function activeWorkoutSnapshot(): string | null {
  try {
    return localStorage.getItem(ACTIVE_WORKOUT_KEY);
  } catch {
    return null;
  }
}
