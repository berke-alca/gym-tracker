-- =====================================================================
-- Gym-Tracker: Datenbankfunktionen (RPC)
-- Alle Funktionen laufen als SECURITY INVOKER, d. h. mit den Rechten
-- des aufrufenden Nutzers – RLS gilt also auch hier.
-- =====================================================================

-- ---------------------------------------------------------------------
-- save_workout: speichert ein komplettes Training atomar (eine
-- Transaktion) und erkennt neue persönliche Rekorde.
--
-- Idempotenz: Die Session-ID wird im Client erzeugt. Wird dasselbe
-- Training (z. B. nach Verbindungsabbruch) erneut gesendet, existiert
-- die ID bereits und es wird NICHTS doppelt angelegt.
-- ---------------------------------------------------------------------
create or replace function public.save_workout(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_session_id  uuid := (payload ->> 'id')::uuid;
  v_started     timestamptz := (payload ->> 'started_at')::timestamptz;
  v_inserted    uuid;
  v_ex          jsonb;
  v_set         jsonb;
  v_volume      numeric(12,2);
  v_new_prs     jsonb := '[]'::jsonb;
  r             record;
  v_prev        numeric;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  if v_session_id is null or v_started is null then
    raise exception 'Ungültiges Training: id und started_at sind Pflicht' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(payload -> 'exercises', '[]'::jsonb)) <> 'array' then
    raise exception 'Ungültiges Training: exercises muss ein Array sein' using errcode = '22023';
  end if;

  insert into public.workout_sessions (id, user_id, plan_id, name, started_at, ended_at, duration_seconds, notes)
  values (
    v_session_id,
    v_uid,
    nullif(payload ->> 'plan_id', '')::uuid,
    coalesce(nullif(btrim(payload ->> 'name'), ''), 'Training'),
    v_started,
    coalesce((payload ->> 'ended_at')::timestamptz, v_started),
    greatest(0, least(86400, coalesce((payload ->> 'duration_seconds')::int, 0))),
    nullif(payload ->> 'notes', '')
  )
  on conflict (id) do nothing
  returning id into v_inserted;

  -- Bereits gespeichert -> nichts tun (doppelte Synchronisierung)
  if v_inserted is null then
    return jsonb_build_object('status', 'exists', 'id', v_session_id, 'new_records', '[]'::jsonb);
  end if;

  for v_ex in select * from jsonb_array_elements(coalesce(payload -> 'exercises', '[]'::jsonb))
  loop
    insert into public.workout_exercises (id, user_id, session_id, exercise_id, exercise_name, primary_muscle, position, completed, notes)
    values (
      (v_ex ->> 'id')::uuid,
      v_uid,
      v_session_id,
      nullif(v_ex ->> 'exercise_id', '')::uuid,
      v_ex ->> 'exercise_name',
      v_ex ->> 'primary_muscle',
      coalesce((v_ex ->> 'position')::int, 0),
      coalesce((v_ex ->> 'completed')::boolean, false),
      nullif(v_ex ->> 'notes', '')
    );

    for v_set in select * from jsonb_array_elements(coalesce(v_ex -> 'sets', '[]'::jsonb))
    loop
      insert into public.workout_sets (id, user_id, workout_exercise_id, position, weight, reps, completed, is_warmup)
      values (
        (v_set ->> 'id')::uuid,
        v_uid,
        (v_ex ->> 'id')::uuid,
        coalesce((v_set ->> 'position')::int, 0),
        coalesce((v_set ->> 'weight')::numeric, 0),
        coalesce((v_set ->> 'reps')::int, 0),
        coalesce((v_set ->> 'completed')::boolean, true),
        coalesce((v_set ->> 'is_warmup')::boolean, false)
      );
    end loop;
  end loop;

  -- Gesamtvolumen (nur abgeschlossene Arbeitssätze)
  select coalesce(sum(s.weight * s.reps), 0)
    into v_volume
  from public.workout_sets s
  join public.workout_exercises we on we.id = s.workout_exercise_id
  where we.session_id = v_session_id and s.completed and not s.is_warmup;

  update public.workout_sessions set total_volume = v_volume where id = v_session_id;

  -- -------------------------------------------------------------------
  -- Rekorderkennung: Bestwerte dieser Einheit je Übung und Typ werden
  -- mit allen anderen Einheiten des Nutzers verglichen.
  -- -------------------------------------------------------------------
  for r in
    with sets as (
      select we.exercise_id, s.weight, s.reps
      from public.workout_sets s
      join public.workout_exercises we on we.id = s.workout_exercise_id
      where we.session_id = v_session_id
        and we.exercise_id is not null
        and s.completed and not s.is_warmup and s.reps > 0
    ),
    candidates as (
      -- schwerstes Gewicht (bei Gleichstand: mehr Wiederholungen)
      (select distinct on (exercise_id) exercise_id, 'max_gewicht'::text as record_type,
             weight::numeric as value, weight, reps
      from sets where weight > 0
      order by exercise_id, weight desc, reps desc)
      union all
      (select distinct on (exercise_id) exercise_id, 'max_wiederholungen', reps::numeric as value, weight, reps
      from sets
      order by exercise_id, reps desc, weight desc)
      union all
      -- Epley-Formel, nur für 1–12 Wiederholungen aussagekräftig
      (select distinct on (exercise_id) exercise_id, 'geschaetztes_1rm',
             round(weight * (1 + reps / 30.0), 2) as value, weight, reps
      from sets where weight > 0 and reps <= 12
      order by exercise_id, round(weight * (1 + reps / 30.0), 2) desc)
      union all
      (select distinct on (exercise_id) exercise_id, 'max_satzvolumen', weight * reps as value, weight, reps
      from sets where weight > 0
      order by exercise_id, weight * reps desc)
    )
    select c.*, e.name as exercise_name
    from candidates c
    join public.exercises e on e.id = c.exercise_id
  loop
    select max(
      case r.record_type
        when 'max_gewicht'        then s.weight
        when 'max_wiederholungen' then s.reps::numeric
        when 'geschaetztes_1rm'   then case when s.reps <= 12 and s.weight > 0 then round(s.weight * (1 + s.reps / 30.0), 2) end
        when 'max_satzvolumen'    then s.weight * s.reps
      end)
      into v_prev
    from public.workout_sets s
    join public.workout_exercises we on we.id = s.workout_exercise_id
    where we.user_id = v_uid
      and we.exercise_id = r.exercise_id
      and we.session_id <> v_session_id
      and s.completed and not s.is_warmup and s.reps > 0
      and (r.record_type = 'max_wiederholungen' or s.weight > 0);

    if v_prev is null or r.value > v_prev then
      insert into public.personal_records (user_id, exercise_id, record_type, value, weight, reps, previous_value, session_id, achieved_at)
      values (v_uid, r.exercise_id, r.record_type, r.value, r.weight, r.reps, v_prev, v_session_id, v_started);

      -- Nur echte Verbesserungen melden (nicht die allererste Ausführung)
      if v_prev is not null then
        v_new_prs := v_new_prs || jsonb_build_object(
          'exercise_id', r.exercise_id,
          'exercise_name', r.exercise_name,
          'record_type', r.record_type,
          'value', r.value,
          'previous_value', v_prev,
          'weight', r.weight,
          'reps', r.reps
        );
      end if;
    end if;
  end loop;

  return jsonb_build_object('status', 'created', 'id', v_session_id, 'total_volume', v_volume, 'new_records', v_new_prs);
end;
$$;

revoke execute on function public.save_workout(jsonb) from public, anon;
grant execute on function public.save_workout(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- last_performance: letzte absolvierte Sätze je Übung
-- (für "Letztes Training: 60 kg × 10" im Live-Modus)
-- ---------------------------------------------------------------------
create or replace function public.last_performance(exercise_ids uuid[])
returns table (
  exercise_id  uuid,
  session_id   uuid,
  started_at   timestamptz,
  set_position integer,
  weight       numeric,
  reps         smallint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with latest as (
    select distinct on (we.exercise_id) we.exercise_id, we.id as workout_exercise_id, ws.id as session_id, ws.started_at
    from public.workout_exercises we
    join public.workout_sessions ws on ws.id = we.session_id
    where we.exercise_id = any (exercise_ids)
      and we.user_id = (select auth.uid())
      and exists (select 1 from public.workout_sets s where s.workout_exercise_id = we.id and s.completed and not s.is_warmup)
    order by we.exercise_id, ws.started_at desc
  )
  select l.exercise_id, l.session_id, l.started_at, s.position, s.weight, s.reps
  from latest l
  join public.workout_sets s on s.workout_exercise_id = l.workout_exercise_id
  where s.completed and not s.is_warmup
  order by l.exercise_id, s.position;
$$;

revoke execute on function public.last_performance(uuid[]) from public, anon;
grant execute on function public.last_performance(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- current_records: aktueller Bestwert je Übung und Rekordtyp
-- ---------------------------------------------------------------------
create or replace view public.current_records
with (security_invoker = true)
as
select distinct on (pr.exercise_id, pr.record_type)
  pr.id, pr.user_id, pr.exercise_id, e.name as exercise_name, e.primary_muscle,
  pr.record_type, pr.value, pr.weight, pr.reps, pr.previous_value, pr.session_id, pr.achieved_at
from public.personal_records pr
join public.exercises e on e.id = pr.exercise_id
order by pr.exercise_id, pr.record_type, pr.value desc, pr.achieved_at asc;

revoke all on public.current_records from anon;
grant select on public.current_records to authenticated;

-- ---------------------------------------------------------------------
-- delete_my_account: Nutzer löscht sein eigenes Konto.
-- SECURITY DEFINER ist nötig, weil normale Nutzer auth.users nicht
-- verändern dürfen. Die Funktion löscht ausschließlich auth.uid().
-- Alle Daten werden per ON DELETE CASCADE entfernt. Storage-Dateien
-- löscht der Client vorher selbst.
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Hilfsfunktionen nicht öffentlich ausführbar machen
revoke execute on function public.handle_new_user() from public, anon, authenticated;
