"use client";

/**
 * Lokaler Speicher (IndexedDB über idb-keyval) für:
 *  - die Outbox der noch nicht synchronisierten Trainings
 *  - einen Offline-Cache von Plänen, Übungen und letzten Leistungen
 * IndexedDB ist robuster und größer als localStorage und überlebt
 * Neustarts der App.
 */
import { createStore, get, set, del } from "idb-keyval";
import type { OutboxItem, OutboxStorage } from "./outbox";

let store: ReturnType<typeof createStore> | null = null;
function db() {
  if (!store) store = createStore("gym-tracker", "kv");
  return store;
}

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  try {
    return await get<T>(key, db());
  } catch {
    return undefined;
  }
}

export async function cacheSet<T>(key: string, value: T): Promise<void> {
  try {
    await set(key, value, db());
  } catch {
    // Speicher voll / privater Modus – App funktioniert online trotzdem
  }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    await del(key, db());
  } catch {
    /* ignorieren */
  }
}

export const idbOutboxStorage: OutboxStorage = {
  async load() {
    return (await cacheGet<OutboxItem[]>("outbox")) ?? [];
  },
  async save(items) {
    await set("outbox", items, db());
  },
};

/** Beim Abmelden alle lokalen Daten entfernen (Datenschutz auf geteilten Geräten). */
export async function clearLocalData(): Promise<void> {
  const keys = ["outbox", "cache:bundle", "cache:profile"];
  await Promise.all(keys.map((k) => cacheDel(k)));
  try {
    localStorage.removeItem(ACTIVE_WORKOUT_KEY);
  } catch {
    /* ignorieren */
  }
}

export const ACTIVE_WORKOUT_KEY = "gt.activeWorkout.v1";
