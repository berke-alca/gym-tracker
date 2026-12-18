-- Integrationstest für RLS, save_workout (Idempotenz + Rekorde) und Storage.
-- Läuft mit: npm run test:db   (benötigt lokales PostgreSQL, siehe README)
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.de', '{"display_name":"Anna"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.de', '{}');

-- Profil wurde per Trigger angelegt
do $$ begin
  assert (select count(*) from public.profiles) = 2, 'Profile fehlen';
  assert (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Anna', 'display_name falsch';
end $$;

-- ===================== Nutzer A ==============================
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare
  v_plan uuid;
  v_bench uuid := (select id from public.exercises where name = 'Bankdrücken' and user_id is null);
  v_res jsonb;
begin
  assert v_bench is not null, 'Standardübung fehlt';
  assert (select count(*) from public.exercises) >= 60, 'Seed-Übungen nicht sichtbar';

  insert into public.training_plans (name) values ('Push') returning id into v_plan;
  insert into public.plan_exercises (plan_id, exercise_id, position, target_sets, target_reps, target_weight)
  values (v_plan, v_bench, 0, 3, 10, 60);

  -- eigene Übung
  insert into public.exercises (name, primary_muscle, equipment) values ('Meine Übung', 'brust', 'maschine');

  -- Training 1
  v_res := public.save_workout(jsonb_build_object(
    'id', 'aaaaaaaa-0000-0000-0000-000000000001',
    'plan_id', v_plan, 'name', 'Push',
    'started_at', '2026-12-01T10:00:00Z', 'ended_at', '2026-12-01T11:00:00Z', 'duration_seconds', 3600,
    'exercises', jsonb_build_array(jsonb_build_object(
      'id', 'bbbbbbbb-0000-0000-0000-000000000001', 'exercise_id', v_bench,
      'exercise_name', 'Bankdrücken', 'primary_muscle', 'brust', 'position', 0, 'completed', true,
      'sets', jsonb_build_array(
        jsonb_build_object('id', 'cccccccc-0000-0000-0000-000000000001', 'position', 0, 'weight', 60, 'reps', 10),
        jsonb_build_object('id', 'cccccccc-0000-0000-0000-000000000002', 'position', 1, 'weight', 60, 'reps', 8),
        jsonb_build_object('id', 'cccccccc-0000-0000-0000-000000000003', 'position', 2, 'weight', 20, 'reps', 15, 'is_warmup', true)
      )))));
  assert v_res ->> 'status' = 'created', 'Training 1 nicht angelegt';
  assert (v_res ->> 'total_volume')::numeric = 1080, 'Volumen falsch: ' || (v_res ->> 'total_volume');
  assert jsonb_array_length(v_res -> 'new_records') = 0, 'Erstes Training darf keine "neuen" Rekorde melden';
  assert (select count(*) from public.personal_records) = 4, 'Basis-Rekorde fehlen';

  -- Erneutes Senden desselben Trainings -> keine Duplikate
  v_res := public.save_workout(jsonb_build_object(
    'id', 'aaaaaaaa-0000-0000-0000-000000000001', 'name', 'Push',
    'started_at', '2026-12-01T10:00:00Z', 'exercises', '[]'::jsonb));
  assert v_res ->> 'status' = 'exists', 'Idempotenz verletzt';
  assert (select count(*) from public.workout_sessions) = 1, 'Doppeltes Training';
  assert (select count(*) from public.workout_sets) = 3, 'Sätze verändert';

  -- Training 2 mit mehr Gewicht -> Rekord
  v_res := public.save_workout(jsonb_build_object(
    'id', 'aaaaaaaa-0000-0000-0000-000000000002', 'plan_id', v_plan, 'name', 'Push',
    'started_at', '2026-12-08T10:00:00Z', 'ended_at', '2026-12-08T11:00:00Z', 'duration_seconds', 3500,
    'exercises', jsonb_build_array(jsonb_build_object(
      'id', 'bbbbbbbb-0000-0000-0000-000000000002', 'exercise_id', v_bench,
      'exercise_name', 'Bankdrücken', 'primary_muscle', 'brust', 'position', 0, 'completed', true,
      'sets', jsonb_build_array(
        jsonb_build_object('id', 'cccccccc-0000-0000-0000-000000000011', 'position', 0, 'weight', 65, 'reps', 8)
      )))));
  assert exists (select 1 from jsonb_array_elements(v_res -> 'new_records') x where x ->> 'record_type' = 'max_gewicht' and (x ->> 'value')::numeric = 65),
    'Gewichtsrekord nicht erkannt: ' || v_res::text;
  assert not exists (select 1 from jsonb_array_elements(v_res -> 'new_records') x where x ->> 'record_type' = 'max_wiederholungen'),
    'Falscher Wiederholungsrekord';
  assert (select value from public.current_records where exercise_id = v_bench and record_type = 'max_gewicht') = 65, 'current_records falsch';

  -- Letzte Leistung = Training 2
  assert (select count(*) from public.last_performance(array[v_bench])) = 1, 'last_performance falsch';
  assert (select weight from public.last_performance(array[v_bench])) = 65, 'last_performance Gewicht falsch';

  -- Statistik-View
  assert (select count(*) from public.workout_set_facts) = 4, 'workout_set_facts falsch';

  -- Validierung greift
  begin
    insert into public.body_weight_entries (date, weight) values ('2026-12-01', 5);
    assert false, 'CHECK für Gewicht greift nicht';
  exception when check_violation then null;
  end;
  insert into public.body_weight_entries (date, weight) values ('2026-12-01', 82.4);

  -- Storage: eigener Ordner ok
  insert into storage.objects (bucket_id, name) values ('progress-photos', '11111111-1111-1111-1111-111111111111/foto.jpg');
end $$;

-- Training löschen -> Rekorde dieser Einheit verschwinden, alte bleiben
do $$ begin
  delete from public.workout_sessions where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  assert (select value from public.current_records cr join public.exercises e on e.id = cr.exercise_id
          where e.name = 'Bankdrücken' and record_type = 'max_gewicht') = 60, 'Rekord-Rollback falsch';
end $$;

-- ===================== Nutzer B ==============================
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);

do $$
declare
  v_plan_a uuid;
begin
  assert (select count(*) from public.training_plans) = 0, 'B sieht Pläne von A';
  assert (select count(*) from public.workout_sessions) = 0, 'B sieht Trainings von A';
  assert (select count(*) from public.workout_set_facts) = 0, 'B sieht Sätze von A';
  assert (select count(*) from public.body_weight_entries) = 0, 'B sieht Gewicht von A';
  assert (select count(*) from public.personal_records) = 0, 'B sieht Rekorde von A';
  assert (select count(*) from public.profiles) = 1, 'B sieht fremde Profile';
  assert not exists (select 1 from public.exercises where name = 'Meine Übung'), 'B sieht eigene Übung von A';
  assert (select count(*) from storage.objects) = 0, 'B sieht Dateien von A';

  -- B versucht, sich mit A's user_id einzutragen
  begin
    insert into public.training_plans (user_id, name) values ('11111111-1111-1111-1111-111111111111', 'Hack');
    assert false, 'B konnte Plan für A anlegen';
  exception when insufficient_privilege then null;
  end;

  -- B versucht, Übung an A's Plan zu hängen (Plan-ID erraten)
  reset role;
  select id into v_plan_a from public.training_plans limit 1;
  set role authenticated;
  begin
    insert into public.plan_exercises (plan_id, exercise_id)
    values (v_plan_a, (select id from public.exercises where user_id is null limit 1));
    assert false, 'B konnte Übung an fremden Plan hängen';
  exception when foreign_key_violation then null;
  end;

  -- B versucht, in A's Storage-Ordner hochzuladen
  begin
    insert into storage.objects (bucket_id, name) values ('progress-photos', '11111111-1111-1111-1111-111111111111/hack.jpg');
    assert false, 'B konnte in fremden Ordner hochladen';
  exception when insufficient_privilege then null;
  end;

  -- B versucht, A's Training zu überschreiben (gleiche ID)
  assert (public.save_workout(jsonb_build_object(
    'id', 'aaaaaaaa-0000-0000-0000-000000000001', 'name', 'Hack',
    'started_at', '2026-12-01T10:00:00Z')) ->> 'status') = 'exists', 'Fremde Session überschrieben';

  -- Konto löschen
  perform public.delete_my_account();
end $$;

reset role;
do $$ begin
  assert (select count(*) from auth.users) = 1, 'Konto nicht gelöscht';
  assert (select count(*) from public.workout_sessions where user_id = '11111111-1111-1111-1111-111111111111') = 1, 'Daten von A betroffen';
end $$;

-- Anon darf nichts lesen
set role anon;
do $$ begin
  begin
    perform 1 from public.training_plans;
    assert false, 'anon hat Lesezugriff';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Übungsnotizen ("Mein Gewicht"): nur eigene, auch für Standardübungen
insert into auth.users (id, email) values ('33333333-3333-3333-3333-333333333333', 'c@test.de');
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare v_bench uuid := (select id from public.exercises where name = 'Bankdrücken' and user_id is null);
begin
  insert into public.exercise_notes (exercise_id, working_weight, note) values (v_bench, 62.5, 'Sitz Stufe 4');
  insert into public.exercise_notes (exercise_id, working_weight, note) values (v_bench, 65, null)
    on conflict (user_id, exercise_id) do update set working_weight = excluded.working_weight, note = excluded.note;
  assert (select working_weight from public.exercise_notes where exercise_id = v_bench) = 65, 'Upsert Notiz fehlgeschlagen';
end $$;
reset role;
create temp table own_ex as select id from public.exercises where user_id = '11111111-1111-1111-1111-111111111111' limit 1;
grant select on own_ex to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$ begin
  assert (select count(*) from public.exercise_notes) = 0, 'Fremde Notizen sichtbar';
  begin
    insert into public.exercise_notes (exercise_id, working_weight) values ((select id from own_ex), 10);
    assert false, 'Notiz für fremde Übung angelegt';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Kraft-Tagebuch: ein manueller Eintrag pro Übung und Tag, nur eigene sichtbar
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare v_bench uuid := (select id from public.exercises where name = 'Bankdrücken' and user_id is null);
begin
  insert into public.strength_log (exercise_id, date, weight, reps) values (v_bench, '2026-12-10', 70, 5);
  insert into public.strength_log (exercise_id, date, weight, reps) values (v_bench, '2026-12-10', 72.5, 3)
    on conflict (user_id, exercise_id, date) do update set weight = excluded.weight, reps = excluded.reps;
  assert (select count(*) from public.strength_log) = 1, 'Doppelter Tageseintrag';
  assert (select weight from public.strength_log) = 72.5, 'Eintrag nicht ersetzt';
end $$;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$ begin
  assert (select count(*) from public.strength_log) = 0, 'Fremde Tagebucheinträge sichtbar';
  begin
    insert into public.strength_log (exercise_id, weight) values ((select id from own_ex), 10);
    assert false, 'Eintrag für fremde Übung angelegt';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Feste Trainingstage: nur eigene Pläne, Plan-Löschen räumt auf
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare v_plan uuid;
begin
  insert into public.training_plans (name) values ('Wochenplan-Test') returning id into v_plan;
  insert into public.weekly_schedule (weekday, type, plan_id) values (0, 'training', v_plan), (2, 'ruhetag', null);
  assert (select count(*) from public.weekly_schedule) = 2, 'Wochenplan nicht gespeichert';
  begin
    insert into public.weekly_schedule (weekday, type, plan_id) values (3, 'training', null);
    assert false, 'Training ohne Plan erlaubt';
  exception when check_violation then null;
  end;
  delete from public.training_plans where id = v_plan;
  assert (select count(*) from public.weekly_schedule) = 1, 'Tag mit gelöschtem Plan bleibt stehen';
end $$;
reset role;
create temp table own_plan as select id from public.training_plans where user_id = '11111111-1111-1111-1111-111111111111' limit 1;
grant select on own_plan to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$ begin
  assert (select count(*) from public.weekly_schedule) = 0, 'Fremder Wochenplan sichtbar';
  begin
    insert into public.weekly_schedule (weekday, type, plan_id) values (0, 'training', (select id from own_plan));
    assert false, 'Fremder Plan im Wochenplan';
  exception when foreign_key_violation then null;
  end;
end $$;
reset role;

-- Übungsbibliothek: Erweiterung vorhanden, keine doppelten Namen
do $$ begin
  assert (select count(*) from public.exercises where user_id is null) >= 160, 'Übungsbibliothek zu klein';
  assert exists (select 1 from public.exercises where name = 'Hip Thrust (Maschine)' and primary_muscle = 'gesaess'), 'Po-Übungen fehlen';
end $$;

-- Pausen-Wecker & Push-Abos: nur eigene, Wecker genau einmal abholbar
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  perform public.save_push_subscription('https://push.example/abc', 'p256', 'authkey');
  perform public.set_rest_alarm(now() + interval '90 seconds', 'Bankdrücken');
  perform public.set_rest_alarm(now() + interval '105 seconds', 'Bankdrücken');
  assert (select count(*) from public.rest_alarms) = 1, 'Mehr als ein Wecker pro Nutzer';
  begin
    perform public.set_rest_alarm(now() + interval '2 hours', 'x');
    assert false, 'Zu lange Pause erlaubt';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.claim_due_rest_alarms();
    assert false, 'Nutzer darf Wecker abholen';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.rest_alarms (fire_at) values (now());
    assert false, 'Direktes Schreiben in rest_alarms erlaubt';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$ begin
  assert (select count(*) from public.rest_alarms) = 0, 'Fremder Wecker sichtbar';
  assert (select count(*) from public.push_subscriptions) = 0, 'Fremdes Push-Abo sichtbar';
  -- Dasselbe Gerät meldet sich mit anderem Konto an → Abo wechselt den Besitzer
  perform public.save_push_subscription('https://push.example/abc', 'p256b', 'authb');
  assert (select count(*) from public.push_subscriptions) = 1, 'Gerät nicht übernommen';
  perform public.clear_rest_alarm();
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.rest_alarms) = 1, 'Fremder Nutzer hat Wecker gelöscht';
  update public.rest_alarms set fire_at = now() - interval '1 second';
end $$;
set role service_role;
do $$ begin
  assert (select count(*) from public.claim_due_rest_alarms()) = 1, 'Fälliger Wecker nicht geliefert';
  assert (select count(*) from public.claim_due_rest_alarms()) = 0, 'Wecker doppelt geliefert';
end $$;
reset role;

select 'ALLE DB-TESTS BESTANDEN' as ergebnis;
