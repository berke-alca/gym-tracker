import { describe, expect, it, vi } from "vitest";
import { createOutbox, memoryStorage, type SaveResult } from "./outbox";
import type { WorkoutPayload } from "@/lib/workout/active";

const payload = (id: string): WorkoutPayload => ({
  id,
  plan_id: null,
  name: "Test",
  started_at: "2026-12-18T17:00:00.000Z",
  ended_at: "2026-12-18T18:00:00.000Z",
  duration_seconds: 3600,
  notes: null,
  exercises: [],
});

/** Simuliert den Server: kennt IDs und legt nichts doppelt an (wie save_workout). */
function fakeServer() {
  const saved = new Map<string, WorkoutPayload>();
  let online = true;
  const send = vi.fn(async (p: WorkoutPayload): Promise<SaveResult> => {
    if (!online) throw new TypeError("Failed to fetch");
    if (saved.has(p.id)) return { status: "exists", id: p.id };
    saved.set(p.id, p);
    return { status: "created", id: p.id };
  });
  return { saved, send, setOnline: (v: boolean) => (online = v) };
}

describe("Outbox / Offline-Sync", () => {
  it("speichert offline lokal und synchronisiert später genau einmal", async () => {
    const server = fakeServer();
    const storage = memoryStorage();
    const outbox = createOutbox(storage, server.send);

    server.setOnline(false);
    await outbox.enqueue(payload("a"));
    const r1 = await outbox.flush();
    expect(r1.synced).toHaveLength(0);
    expect(r1.failed[0].retryable).toBe(true);
    expect(storage.items).toHaveLength(1);
    expect(storage.items[0].attempts).toBe(1);

    server.setOnline(true);
    const r2 = await outbox.flush();
    expect(r2.synced.map((s) => s.result.status)).toEqual(["created"]);
    expect(storage.items).toHaveLength(0);
    expect(server.saved.size).toBe(1);
  });

  it("doppeltes Einreihen desselben Trainings erzeugt keinen zweiten Eintrag", async () => {
    const server = fakeServer();
    const outbox = createOutbox(memoryStorage(), server.send);
    await outbox.enqueue(payload("a"));
    await outbox.enqueue(payload("a"));
    expect(await outbox.pending()).toHaveLength(1);
  });

  it("erneutes Senden nach verlorener Antwort ist harmlos (Idempotenz)", async () => {
    const server = fakeServer();
    const storage = memoryStorage();
    // Server speichert, aber die Antwort geht verloren
    const flaky = vi.fn(async (p: WorkoutPayload) => {
      await server.send(p);
      throw new TypeError("network error");
    });
    await createOutbox(storage, flaky).enqueue(payload("a"));
    await createOutbox(storage, flaky).flush();
    expect(storage.items).toHaveLength(1);
    const r = await createOutbox(storage, server.send).flush();
    expect(r.synced[0].result.status).toBe("exists");
    expect(server.saved.size).toBe(1);
    expect(storage.items).toHaveLength(0);
  });

  it("parallele flush-Aufrufe senden nicht doppelt", async () => {
    const server = fakeServer();
    const outbox = createOutbox(memoryStorage(), server.send);
    await outbox.enqueue(payload("a"));
    await outbox.enqueue(payload("b"));
    await Promise.all([outbox.flush(), outbox.flush(), outbox.flush()]);
    expect(server.send).toHaveBeenCalledTimes(2);
  });

  it("dauerhafte Fehler blockieren andere Trainings nicht", async () => {
    const storage = memoryStorage();
    const send = vi.fn(async (p: WorkoutPayload): Promise<SaveResult> => {
      if (p.id === "bad") throw new Error("violates check constraint");
      return { status: "created", id: p.id };
    });
    const outbox = createOutbox(storage, send);
    await outbox.enqueue(payload("bad"));
    await outbox.enqueue(payload("good"));
    const r = await outbox.flush();
    expect(r.synced.map((s) => s.item.id)).toEqual(["good"]);
    expect(r.failed[0]).toMatchObject({ retryable: false });
    expect(storage.items.map((i) => i.id)).toEqual(["bad"]);
  });
});
