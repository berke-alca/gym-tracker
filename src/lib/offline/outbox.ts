/**
 * Outbox-Muster für zuverlässige Offline-Synchronisierung.
 *
 * Ein beendetes Training wird ZUERST lokal in die Outbox geschrieben und
 * erst danach an den Server gesendet. Klappt das Senden nicht (offline,
 * Timeout, Tab geschlossen), bleibt der Eintrag liegen und wird später
 * erneut gesendet. Weil die Trainings-ID im Client erzeugt wurde und der
 * Server bei bekannter ID nichts tut, ist mehrfaches Senden ungefährlich.
 *
 * Die Logik ist von Speicher und Netzwerk entkoppelt (Dependency
 * Injection), damit sie sich ohne Browser testen lässt.
 */
import type { WorkoutPayload } from "@/lib/workout/active";

export interface OutboxItem {
  id: string;
  payload: WorkoutPayload;
  createdAt: number;
  attempts: number;
  lastError: string | null;
}

export interface SaveResult {
  status: "created" | "exists";
  id: string;
  total_volume?: number;
  new_records?: NewRecord[];
}

export interface NewRecord {
  exercise_id: string;
  exercise_name: string;
  record_type: string;
  value: number;
  previous_value: number | null;
  weight: number | null;
  reps: number | null;
}

export interface OutboxStorage {
  load(): Promise<OutboxItem[]>;
  save(items: OutboxItem[]): Promise<void>;
}

export type Sender = (payload: WorkoutPayload) => Promise<SaveResult>;

/** Fehler, bei denen sich ein späterer Versuch lohnt (Netzwerk, Server down). */
export function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /fetch|network|timeout|load failed|offline|503|502|504|ECONN|abort/i.test(msg);
}

export function createOutbox(storage: OutboxStorage, send: Sender) {
  let running: Promise<FlushReport> | null = null;

  async function enqueue(payload: WorkoutPayload): Promise<void> {
    const items = await storage.load();
    if (items.some((i) => i.id === payload.id)) return; // schon drin -> nichts doppelt
    items.push({ id: payload.id, payload, createdAt: Date.now(), attempts: 0, lastError: null });
    await storage.save(items);
  }

  async function pending(): Promise<OutboxItem[]> {
    return storage.load();
  }

  async function remove(id: string): Promise<void> {
    const items = await storage.load();
    await storage.save(items.filter((i) => i.id !== id));
  }

  async function doFlush(): Promise<FlushReport> {
    const report: FlushReport = { synced: [], failed: [], remaining: 0 };
    const items = await storage.load();
    for (const item of items) {
      try {
        const result = await send(item.payload);
        report.synced.push({ item, result });
        await remove(item.id);
      } catch (err) {
        const retryable = isRetryableError(err);
        const message = err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? err);
        const current = await storage.load();
        await storage.save(
          current.map((i) => (i.id === item.id ? { ...i, attempts: i.attempts + 1, lastError: message } : i)),
        );
        report.failed.push({ item, error: message, retryable });
        // Bei Netzwerkfehlern brauchen wir die restlichen gar nicht zu versuchen
        if (retryable) break;
      }
    }
    report.remaining = (await storage.load()).length;
    return report;
  }

  /** Sendet alle wartenden Einträge. Parallele Aufrufe teilen sich einen Lauf. */
  function flush(): Promise<FlushReport> {
    if (!running) {
      running = doFlush().finally(() => {
        running = null;
      });
    }
    return running;
  }

  return { enqueue, flush, pending, remove };
}

export interface FlushReport {
  synced: { item: OutboxItem; result: SaveResult }[];
  failed: { item: OutboxItem; error: string; retryable: boolean }[];
  remaining: number;
}

/** In-Memory-Speicher (für Tests). */
export function memoryStorage(initial: OutboxItem[] = []): OutboxStorage & { items: OutboxItem[] } {
  const s = {
    items: [...initial],
    async load() {
      return s.items.map((i) => ({ ...i }));
    },
    async save(items: OutboxItem[]) {
      s.items = items.map((i) => ({ ...i }));
    },
  };
  return s;
}
