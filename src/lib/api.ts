"use client";

/**
 * Datenzugriff (Repository-Schicht). Seiten rufen nur diese Funktionen auf
 * und kennen keine SQL-/PostgREST-Details. Alle Abfragen laufen über den
 * angemeldeten Nutzer – RLS filtert automatisch auf eigene Daten.
 */
import { getSupabase } from "@/lib/supabase/client";
import type { Tables, TablesInsert, TablesUpdate, Json } from "@/lib/database.types";
import { cacheGet, cacheSet } from "@/lib/offline/store";
import { VISIBLE_RECORD_TYPES } from "@/lib/constants";
import { toISODate } from "@/lib/utils";
import type { LastPerformanceMap } from "@/lib/workout/active";
import type { SaveResult } from "@/lib/offline/outbox";
import type { WorkoutPayload } from "@/lib/workout/active";

export type Profile = Tables<"profiles">;
export type Exercise = Tables<"exercises">;
export type ExerciseNote = Tables<"exercise_notes">;
/** Persönliche Maschinen-Infos pro Übung, nach exercise_id. */
export type MachineNotes = Record<string, { weight: number | null; note: string | null }>;
export type Plan = Tables<"training_plans">;
export type PlanExercise = Tables<"plan_exercises">;
export type PlanExerciseWithExercise = PlanExercise & { exercise: Exercise };
export type PlanWithExercises = Plan & { plan_exercises: PlanExerciseWithExercise[] };
export type Session = Tables<"workout_sessions">;
export type WorkoutExercise = Tables<"workout_exercises">;
export type WorkoutSet = Tables<"workout_sets">;
export type SessionDetail = Session & {
  workout_exercises: (WorkoutExercise & { workout_sets: WorkoutSet[] })[];
  plan: Pick<Plan, "id" | "name" | "color"> | null;
};
export type WeightEntry = Tables<"body_weight_entries">;
export type Measurement = Tables<"body_measurements">;
export type CalendarEvent = Tables<"calendar_events">;
export type Goal = Tables<"personal_goals">;
export type CurrentRecord = Tables<"current_records">;
export type PersonalRecord = Tables<"personal_records">;
export type Photo = Tables<"progress_photos">;
export type SetFact = Tables<"workout_set_facts">;

const sb = () => getSupabase();

function check<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<T>;
}

/** PostgREST liefert max. 1000 Zeilen pro Anfrage – hier wird seitenweise geladen. */
async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const res = await build(from, from + pageSize - 1);
    if (res.error) throw new Error(res.error.message);
    const rows = res.data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

// ---------------------------------------------------------------------
// Auth / Profil
// ---------------------------------------------------------------------
export async function getUserId(): Promise<string> {
  const { data } = await sb().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Nicht angemeldet");
  return id;
}

export async function getProfile(): Promise<Profile> {
  const uid = await getUserId();
  try {
    const p = check(await sb().from("profiles").select("*").eq("id", uid).single());
    await cacheSet("cache:profile", p);
    return p;
  } catch (e) {
    const cached = await cacheGet<Profile>("cache:profile");
    if (cached && cached.id === uid) return cached;
    throw e;
  }
}

export async function updateProfile(patch: TablesUpdate<"profiles">): Promise<Profile> {
  const uid = await getUserId();
  const p = check(await sb().from("profiles").update(patch).eq("id", uid).select("*").single());
  await cacheSet("cache:profile", p);
  return p;
}

// ---------------------------------------------------------------------
// Übungen
// ---------------------------------------------------------------------
export async function listExercises(): Promise<Exercise[]> {
  return check(await sb().from("exercises").select("*").order("name"));
}

export async function getExercise(id: string): Promise<Exercise> {
  return check(await sb().from("exercises").select("*").eq("id", id).single());
}

export async function createExercise(input: TablesInsert<"exercises">): Promise<Exercise> {
  const uid = await getUserId();
  return check(await sb().from("exercises").insert({ ...input, user_id: uid }).select("*").single());
}

export async function updateExercise(id: string, patch: TablesUpdate<"exercises">): Promise<Exercise> {
  return check(await sb().from("exercises").update(patch).eq("id", id).select("*").single());
}

export async function deleteExercise(id: string): Promise<void> {
  const ex = await getExercise(id);
  if (ex.image_path) await sb().storage.from("exercise-images").remove([ex.image_path]);
  check(await sb().from("exercises").delete().eq("id", id));
}

export async function listExerciseNotes(): Promise<MachineNotes> {
  const rows = check(await sb().from("exercise_notes").select("exercise_id, working_weight, note"));
  const map: MachineNotes = {};
  for (const r of rows) map[r.exercise_id] = { weight: r.working_weight === null ? null : Number(r.working_weight), note: r.note };
  return map;
}

export async function getExerciseNote(exerciseId: string): Promise<{ weight: number | null; note: string | null } | null> {
  const row = check(await sb().from("exercise_notes").select("working_weight, note").eq("exercise_id", exerciseId).maybeSingle());
  return row ? { weight: row.working_weight === null ? null : Number(row.working_weight), note: row.note } : null;
}

/**
 * Speichert "Mein Gewicht" + Maschinen-Notiz. Ein geändertes Gewicht wird
 * zusätzlich als heutiger Eintrag im Kraft-Tagebuch festgehalten.
 * Sind beide Felder leer, wird die Notiz gelöscht.
 */
export async function saveExerciseNote(exerciseId: string, weight: number | null, note: string | null): Promise<void> {
  const uid = await getUserId();
  const clean = note?.trim() || null;
  const before = await getExerciseNote(exerciseId);
  if (weight !== null && weight !== before?.weight) {
    check(
      await sb()
        .from("strength_log")
        .upsert({ user_id: uid, exercise_id: exerciseId, date: toISODate(new Date()), weight }, { onConflict: "user_id,exercise_id,date" }),
    );
  }
  if (weight === null && !clean) {
    check(await sb().from("exercise_notes").delete().eq("exercise_id", exerciseId));
  } else {
    check(await sb().from("exercise_notes").upsert({ user_id: uid, exercise_id: exerciseId, working_weight: weight, note: clean }, { onConflict: "user_id,exercise_id" }));
  }
  await patchBundleNote(exerciseId, weight === null && !clean ? null : { weight, note: clean });
}

// ---------------------------------------------------------------------
// Kraft-Tagebuch
// ---------------------------------------------------------------------
export type StrengthLog = Tables<"strength_log">;

export async function listStrengthLogs(exerciseId?: string): Promise<StrengthLog[]> {
  return fetchAll<StrengthLog>((from, to) => {
    let q = sb().from("strength_log").select("*").order("date", { ascending: false }).range(from, to);
    if (exerciseId) q = q.eq("exercise_id", exerciseId);
    return q;
  });
}

/** Alle Arbeitssätze einer Übung (für das Tagebuch). */
export async function listSetFactsForExercise(exerciseId: string): Promise<SetFact[]> {
  return fetchAll<SetFact>((from, to) =>
    sb().from("workout_set_facts").select("*").eq("exercise_id", exerciseId).order("started_at", { ascending: false }).order("set_id").range(from, to),
  );
}

export async function sessionNames(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const rows = check(await sb().from("workout_sessions").select("id, name").in("id", ids));
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

/**
 * Speichert einen Tagebucheintrag. Pro Übung und Tag gibt es höchstens einen
 * manuellen Eintrag – erneutes Speichern am selben Tag ersetzt ihn.
 * Der neueste manuelle Eintrag wird außerdem als „Mein Gewicht“ gemerkt
 * (Startgewicht im Training).
 */
export async function saveStrengthLog(entry: { exerciseId: string; date: string; weight: number; reps: number | null; note: string | null }): Promise<void> {
  const uid = await getUserId();
  check(
    await sb()
      .from("strength_log")
      .upsert(
        { user_id: uid, exercise_id: entry.exerciseId, date: entry.date, weight: entry.weight, reps: entry.reps, note: entry.note?.trim() || null },
        { onConflict: "user_id,exercise_id,date" },
      ),
  );
  await syncWorkingWeight(entry.exerciseId);
}

export async function deleteStrengthLog(id: string, exerciseId: string): Promise<void> {
  check(await sb().from("strength_log").delete().eq("id", id));
  await syncWorkingWeight(exerciseId);
}

/** Setzt „Mein Gewicht“ auf den neuesten manuellen Eintrag (Maschinen-Notiz bleibt). */
async function syncWorkingWeight(exerciseId: string): Promise<void> {
  const uid = await getUserId();
  const latest = check(await sb().from("strength_log").select("weight").eq("exercise_id", exerciseId).order("date", { ascending: false }).limit(1));
  const weight = latest[0] ? Number(latest[0].weight) : null;
  const existing = await getExerciseNote(exerciseId);
  if (weight === null && !existing?.note) {
    check(await sb().from("exercise_notes").delete().eq("exercise_id", exerciseId));
  } else {
    check(await sb().from("exercise_notes").upsert({ user_id: uid, exercise_id: exerciseId, working_weight: weight, note: existing?.note ?? null }, { onConflict: "user_id,exercise_id" }));
  }
  await patchBundleNote(exerciseId, weight === null && !existing?.note ? null : { weight, note: existing?.note ?? null });
}

async function patchBundleNote(exerciseId: string, value: { weight: number | null; note: string | null } | null) {
  const cached = await cacheGet<TrainingBundle>("cache:bundle");
  if (!cached) return;
  const notes = { ...(cached.machineNotes ?? {}) };
  if (value) notes[exerciseId] = value;
  else delete notes[exerciseId];
  await cacheSet("cache:bundle", { ...cached, machineNotes: notes });
}

export async function uploadExerciseImage(file: File): Promise<string> {
  const uid = await getUserId();
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from("exercise-images").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function signedUrls(bucket: "exercise-images" | "progress-photos", paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await sb().storage.from(bucket).createSignedUrls(paths, 60 * 60);
  if (error) throw new Error(error.message);
  const map: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  return map;
}

// ---------------------------------------------------------------------
// Trainingspläne
// ---------------------------------------------------------------------
const PLAN_SELECT = "*, plan_exercises(*, exercise:exercises(*))";

function sortPlan(p: PlanWithExercises): PlanWithExercises {
  return { ...p, plan_exercises: [...(p.plan_exercises ?? [])].sort((a, b) => a.position - b.position) };
}

export async function listPlans(): Promise<PlanWithExercises[]> {
  const rows = check(await sb().from("training_plans").select(PLAN_SELECT).order("created_at")) as unknown as PlanWithExercises[];
  return rows.map(sortPlan);
}

export async function getPlan(id: string): Promise<PlanWithExercises> {
  const row = check(await sb().from("training_plans").select(PLAN_SELECT).eq("id", id).single()) as unknown as PlanWithExercises;
  return sortPlan(row);
}

export interface PlanExerciseDraft {
  id?: string;
  exercise_id: string;
  target_sets: number;
  target_reps: number;
  target_weight: number | null;
  rest_seconds: number;
  notes: string | null;
}

export interface PlanDraft {
  name: string;
  description: string | null;
  color: string;
  muscle_groups: string[];
  exercises: PlanExerciseDraft[];
}

/** Legt einen Plan an oder aktualisiert ihn inkl. Übungsliste (Reihenfolge = Position). */
export async function savePlan(draft: PlanDraft, planId?: string): Promise<string> {
  const uid = await getUserId();
  const base = { name: draft.name.trim(), description: draft.description?.trim() || null, color: draft.color, muscle_groups: draft.muscle_groups };
  let id = planId;
  if (id) {
    check(await sb().from("training_plans").update(base).eq("id", id));
  } else {
    const p = check(await sb().from("training_plans").insert({ ...base, user_id: uid }).select("id").single());
    id = p.id;
  }

  const existing = check(await sb().from("plan_exercises").select("id").eq("plan_id", id!));
  const keepIds = new Set(draft.exercises.map((e) => e.id).filter(Boolean) as string[]);
  const toDelete = existing.map((e) => e.id).filter((eid) => !keepIds.has(eid));
  if (toDelete.length) check(await sb().from("plan_exercises").delete().in("id", toDelete));

  const rows = draft.exercises.map((e, position) => ({
    ...(e.id ? { id: e.id } : {}),
    user_id: uid,
    plan_id: id!,
    exercise_id: e.exercise_id,
    position,
    target_sets: e.target_sets,
    target_reps: e.target_reps,
    target_weight: e.target_weight,
    rest_seconds: e.rest_seconds,
    notes: e.notes?.trim() || null,
  }));
  const updates = rows.filter((r) => "id" in r);
  const inserts = rows.filter((r) => !("id" in r));
  if (updates.length) check(await sb().from("plan_exercises").upsert(updates));
  if (inserts.length) check(await sb().from("plan_exercises").insert(inserts));
  return id!;
}

export async function deletePlan(id: string): Promise<void> {
  check(await sb().from("training_plans").delete().eq("id", id));
}

export async function duplicatePlan(id: string): Promise<string> {
  const p = await getPlan(id);
  return savePlan({
    name: `${p.name} (Kopie)`.slice(0, 80),
    description: p.description,
    color: p.color,
    muscle_groups: p.muscle_groups,
    exercises: p.plan_exercises.map((pe) => ({
      exercise_id: pe.exercise_id,
      target_sets: pe.target_sets,
      target_reps: pe.target_reps,
      target_weight: pe.target_weight,
      rest_seconds: pe.rest_seconds,
      notes: pe.notes,
    })),
  });
}

// ---------------------------------------------------------------------
// Offline-Bundle für den Trainingsmodus
// ---------------------------------------------------------------------
export interface TrainingBundle {
  userId: string;
  plans: PlanWithExercises[];
  exercises: Exercise[];
  lastPerformance: LastPerformanceMap;
  /** Optional, weil ältere Caches das Feld noch nicht haben. */
  machineNotes?: MachineNotes;
  profile: Profile | null;
  savedAt: number;
}

export async function lastPerformance(exerciseIds: string[]): Promise<LastPerformanceMap> {
  if (exerciseIds.length === 0) return {};
  const rows = check(await sb().rpc("last_performance", { exercise_ids: exerciseIds }));
  const map: LastPerformanceMap = {};
  for (const r of rows ?? []) {
    const entry = (map[r.exercise_id] ??= { date: r.started_at, sets: [] });
    entry.sets.push({ weight: Number(r.weight), reps: Number(r.reps) });
  }
  return map;
}

/**
 * Lädt alles, was ein Training braucht, und legt es lokal ab.
 * Offline wird automatisch der letzte Stand aus dem Cache verwendet.
 */
export async function loadTrainingBundle(): Promise<{ bundle: TrainingBundle; fromCache: boolean }> {
  const { data } = await sb().auth.getSession();
  const uid = data.session?.user.id;
  const cached = await cacheGet<TrainingBundle>("cache:bundle");
  try {
    if (!uid) throw new Error("Nicht angemeldet");
    const [plans, exercises, profile, machineNotes] = await Promise.all([listPlans(), listExercises(), getProfile().catch(() => null), listExerciseNotes()]);
    const exIds = Array.from(new Set(plans.flatMap((p) => p.plan_exercises.map((pe) => pe.exercise_id))));
    const last = await lastPerformance(exIds);
    const bundle: TrainingBundle = { userId: uid, plans, exercises, lastPerformance: last, machineNotes, profile, savedAt: Date.now() };
    await cacheSet("cache:bundle", bundle);
    return { bundle, fromCache: false };
  } catch (e) {
    if (cached && (!uid || cached.userId === uid)) return { bundle: cached, fromCache: true };
    throw e;
  }
}

// ---------------------------------------------------------------------
// Trainings
// ---------------------------------------------------------------------
export async function saveWorkout(payload: WorkoutPayload): Promise<SaveResult> {
  const res = await sb().rpc("save_workout", { payload: payload as unknown as Json });
  if (res.error) throw new Error(res.error.message);
  return res.data as unknown as SaveResult;
}

export async function listSessions(opts: { from?: string; to?: string; limit?: number } = {}): Promise<
  (Session & { plan: Pick<Plan, "id" | "name" | "color"> | null; workout_exercises: { id: string }[] })[]
> {
  let q = sb()
    .from("workout_sessions")
    .select("*, plan:training_plans(id, name, color), workout_exercises(id)")
    .order("started_at", { ascending: false });
  if (opts.from) q = q.gte("started_at", opts.from);
  if (opts.to) q = q.lt("started_at", opts.to);
  if (opts.limit) q = q.limit(opts.limit);
  return check(await q) as never;
}

export async function getSession(id: string): Promise<SessionDetail> {
  const row = check(
    await sb()
      .from("workout_sessions")
      .select("*, plan:training_plans(id, name, color), workout_exercises(*, workout_sets(*))")
      .eq("id", id)
      .single(),
  ) as unknown as SessionDetail;
  row.workout_exercises.sort((a, b) => a.position - b.position);
  row.workout_exercises.forEach((we) => we.workout_sets.sort((a, b) => a.position - b.position));
  return row;
}

export async function deleteSession(id: string): Promise<void> {
  check(await sb().from("workout_sessions").delete().eq("id", id));
}

export async function updateSessionMeta(id: string, patch: { name?: string; notes?: string | null }): Promise<void> {
  check(await sb().from("workout_sessions").update(patch).eq("id", id));
}

export async function recordsForSession(sessionId: string): Promise<PersonalRecord[]> {
  return check(await sb().from("personal_records").select("*").eq("session_id", sessionId).not("previous_value", "is", null).in("record_type", VISIBLE_RECORD_TYPES));
}

/** Alle Sätze (flach) in einem Zeitraum – Basis für Statistiken. */
export async function listSetFacts(fromISO?: string): Promise<SetFact[]> {
  return fetchAll<SetFact>((from, to) => {
    let q = sb().from("workout_set_facts").select("*").order("started_at", { ascending: true }).order("set_id").range(from, to);
    if (fromISO) q = q.gte("started_at", fromISO);
    return q;
  });
}

export async function listSessionsLight(fromISO?: string): Promise<Pick<Session, "id" | "started_at" | "duration_seconds" | "total_volume" | "plan_id" | "name">[]> {
  return fetchAll((from, to) => {
    let q = sb()
      .from("workout_sessions")
      .select("id, started_at, duration_seconds, total_volume, plan_id, name")
      .order("started_at", { ascending: true })
      .range(from, to);
    if (fromISO) q = q.gte("started_at", fromISO);
    return q;
  });
}

export async function listCurrentRecords(): Promise<CurrentRecord[]> {
  return check(await sb().from("current_records").select("*").in("record_type", VISIBLE_RECORD_TYPES).order("achieved_at", { ascending: false }));
}

export async function listRecentRecords(limit = 10): Promise<(PersonalRecord & { exercise: Pick<Exercise, "name"> | null })[]> {
  return check(
    await sb()
      .from("personal_records")
      .select("*, exercise:exercises(name)")
      .not("previous_value", "is", null)
      .in("record_type", VISIBLE_RECORD_TYPES)
      .order("achieved_at", { ascending: false })
      .limit(limit),
  ) as never;
}

// ---------------------------------------------------------------------
// Körpergewicht & Maße
// ---------------------------------------------------------------------
export async function listWeights(): Promise<WeightEntry[]> {
  return fetchAll((from, to) => sb().from("body_weight_entries").select("*").order("date", { ascending: true }).range(from, to));
}

export async function upsertWeight(entry: { id?: string; date: string; weight: number; note: string | null }): Promise<void> {
  const uid = await getUserId();
  if (entry.id) {
    check(await sb().from("body_weight_entries").update({ date: entry.date, weight: entry.weight, note: entry.note }).eq("id", entry.id));
  } else {
    check(await sb().from("body_weight_entries").upsert({ user_id: uid, date: entry.date, weight: entry.weight, note: entry.note }, { onConflict: "user_id,date" }));
  }
}

export async function deleteWeight(id: string): Promise<void> {
  check(await sb().from("body_weight_entries").delete().eq("id", id));
}

export async function listMeasurements(): Promise<Measurement[]> {
  return check(await sb().from("body_measurements").select("*").order("date", { ascending: false }));
}

export async function saveMeasurement(m: TablesInsert<"body_measurements">, id?: string): Promise<void> {
  const uid = await getUserId();
  if (id) check(await sb().from("body_measurements").update(m).eq("id", id));
  else check(await sb().from("body_measurements").upsert({ ...m, user_id: uid }, { onConflict: "user_id,date" }));
}

export async function deleteMeasurement(id: string): Promise<void> {
  check(await sb().from("body_measurements").delete().eq("id", id));
}

// ---------------------------------------------------------------------
// Kalender
// ---------------------------------------------------------------------
export async function listCalendarEvents(fromDate: string, toDate: string): Promise<(CalendarEvent & { plan: Pick<Plan, "id" | "name" | "color"> | null })[]> {
  return check(
    await sb()
      .from("calendar_events")
      .select("*, plan:training_plans(id, name, color)")
      .gte("date", fromDate)
      .lte("date", toDate)
      .order("date"),
  ) as never;
}

export async function nextPlannedEvent(fromDate: string): Promise<(CalendarEvent & { plan: Pick<Plan, "id" | "name" | "color"> | null }) | null> {
  const rows = check(
    await sb()
      .from("calendar_events")
      .select("*, plan:training_plans(id, name, color)")
      .eq("type", "training")
      .gte("date", fromDate)
      .order("date")
      .limit(1),
  ) as never as (CalendarEvent & { plan: Pick<Plan, "id" | "name" | "color"> | null })[];
  return rows[0] ?? null;
}

export async function saveCalendarEvent(ev: TablesInsert<"calendar_events">, id?: string): Promise<void> {
  const uid = await getUserId();
  if (id) check(await sb().from("calendar_events").update(ev).eq("id", id));
  else check(await sb().from("calendar_events").insert({ ...ev, user_id: uid }));
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  check(await sb().from("calendar_events").delete().eq("id", id));
}

/** Wiederkehrende Planung: Plan an bestimmten Wochentagen für n Wochen eintragen. */
export async function scheduleRecurring(opts: { planId: string; weekdays: number[]; startDate: string; weeks: number }): Promise<number> {
  const uid = await getUserId();
  const [y, m, d] = opts.startDate.split("-").map(Number);
  const start = new Date(y, m - 1, d);
  const rows: TablesInsert<"calendar_events">[] = [];
  for (let i = 0; i < opts.weeks * 7; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const wd = (day.getDay() + 6) % 7;
    if (opts.weekdays.includes(wd)) {
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      rows.push({ user_id: uid, date: iso, type: "training", plan_id: opts.planId });
    }
  }
  if (rows.length) check(await sb().from("calendar_events").insert(rows));
  return rows.length;
}

// ---------------------------------------------------------------------
// Ziele
// ---------------------------------------------------------------------
export async function listGoals(): Promise<(Goal & { exercise: Pick<Exercise, "id" | "name"> | null })[]> {
  return check(await sb().from("personal_goals").select("*, exercise:exercises(id, name)").order("created_at")) as never;
}

export async function saveGoal(g: TablesInsert<"personal_goals">, id?: string): Promise<void> {
  const uid = await getUserId();
  if (id) check(await sb().from("personal_goals").update(g).eq("id", id));
  else check(await sb().from("personal_goals").insert({ ...g, user_id: uid }));
}

export async function deleteGoal(id: string): Promise<void> {
  check(await sb().from("personal_goals").delete().eq("id", id));
}

export async function markGoalAchieved(id: string, achieved: boolean): Promise<void> {
  check(await sb().from("personal_goals").update({ achieved_at: achieved ? new Date().toISOString() : null }).eq("id", id));
}

// ---------------------------------------------------------------------
// Fortschrittsbilder
// ---------------------------------------------------------------------
export async function listPhotos(): Promise<Photo[]> {
  return check(await sb().from("progress_photos").select("*").order("taken_on", { ascending: false }).order("created_at", { ascending: false }));
}

export async function uploadPhoto(file: Blob, meta: { taken_on: string; pose: string; note: string | null }): Promise<void> {
  const uid = await getUserId();
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const up = await sb().storage.from("progress-photos").upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
  if (up.error) throw new Error(up.error.message);
  const ins = await sb().from("progress_photos").insert({ user_id: uid, storage_path: path, ...meta });
  if (ins.error) {
    await sb().storage.from("progress-photos").remove([path]); // aufräumen
    throw new Error(ins.error.message);
  }
}

export async function deletePhoto(p: Photo): Promise<void> {
  const rm = await sb().storage.from("progress-photos").remove([p.storage_path]);
  if (rm.error) throw new Error(rm.error.message);
  check(await sb().from("progress_photos").delete().eq("id", p.id));
}


// ---------------------------------------------------------------------
// Konto
// ---------------------------------------------------------------------
export async function deleteAccount(): Promise<void> {
  const uid = await getUserId();
  // Zuerst eigene Dateien aus dem Storage entfernen
  for (const bucket of ["progress-photos", "exercise-images"] as const) {
    const { data } = await sb().storage.from(bucket).list(uid, { limit: 1000 });
    const paths = (data ?? []).map((f) => `${uid}/${f.name}`);
    if (paths.length) await sb().storage.from(bucket).remove(paths);
  }
  const res = await sb().rpc("delete_my_account");
  if (res.error) throw new Error(res.error.message);
  await sb().auth.signOut();
}
