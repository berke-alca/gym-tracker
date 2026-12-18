-- =====================================================================
-- Gym-Tracker: Datenbankschema
-- ---------------------------------------------------------------------
-- Grundprinzipien:
--  * Jede Tabelle mit Nutzerdaten hat eine Spalte user_id.
--  * Row Level Security (RLS) ist überall aktiv: Nutzer sehen nur
--    Zeilen mit user_id = auth.uid().
--  * Kind-Tabellen referenzieren ihre Eltern über (id, user_id).
--    Dadurch kann eine Kind-Zeile niemals an einen fremden Datensatz
--    gehängt werden – die Datenbank selbst erzwingt das.
--  * Prüfungen (CHECK) validieren Wertebereiche direkt in der DB.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Erlaubte Muskelgruppen (Schlüssel, Anzeige-Namen liegen im Frontend)
create or replace function public.muscle_groups()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'brust','ruecken','unterer_ruecken','schultern','nacken',
    'bizeps','trizeps','unterarme','bauch','gesaess',
    'quadrizeps','beinbeuger','waden','adduktoren','ganzkoerper'
  ]::text[];
$$;

-- ---------------------------------------------------------------------
-- Profile
-- ---------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  display_name          text check (char_length(display_name) <= 60),
  height_cm             numeric(5,1) check (height_cm between 50 and 260),
  birth_date            date check (birth_date > date '1900-01-01'),
  gender                text check (gender in ('maennlich','weiblich','divers')),
  weekly_workout_goal   smallint not null default 3 check (weekly_workout_goal between 0 and 14),
  default_rest_seconds  smallint not null default 90 check (default_rest_seconds between 0 and 900),
  calorie_goal          integer check (calorie_goal between 0 and 20000),
  protein_goal          integer check (protein_goal between 0 and 2000),
  carbs_goal            integer check (carbs_goal between 0 and 2000),
  fat_goal              integer check (fat_goal between 0 and 2000),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Beim Registrieren automatisch ein Profil anlegen
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 60), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Übungsbibliothek
--   user_id IS NULL  -> globale Standardübung (nur lesbar)
--   user_id = Nutzer -> eigene Übung
-- ---------------------------------------------------------------------
create table public.exercises (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid default auth.uid() references auth.users (id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 100),
  primary_muscle     text not null check (primary_muscle = any (public.muscle_groups())),
  secondary_muscles  text[] not null default '{}' check (secondary_muscles <@ public.muscle_groups()),
  equipment          text not null check (equipment in (
                       'langhantel','kurzhantel','maschine','kabelzug','koerpergewicht',
                       'kettlebell','sz_stange','smith_maschine','widerstandsband','sonstiges')),
  description        text check (char_length(description) <= 2000),
  image_path         text check (char_length(image_path) <= 300),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create unique index exercises_user_name_uq
  on public.exercises (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create index exercises_user_idx on public.exercises (user_id);

create trigger exercises_updated_at before update on public.exercises
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Trainingspläne
-- ---------------------------------------------------------------------
create table public.training_plans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 80),
  description    text check (char_length(description) <= 1000),
  muscle_groups  text[] not null default '{}' check (muscle_groups <@ public.muscle_groups()),
  color          text not null default 'lime' check (color in ('lime','sky','violet','orange','rose','amber','emerald')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, user_id)
);

create index training_plans_user_idx on public.training_plans (user_id);
create trigger training_plans_updated_at before update on public.training_plans
  for each row execute function public.set_updated_at();

create table public.plan_exercises (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid(),
  plan_id        uuid not null,
  exercise_id    uuid not null references public.exercises (id) on delete cascade,
  position       integer not null default 0 check (position >= 0),
  target_sets    smallint not null default 3 check (target_sets between 1 and 20),
  target_reps    smallint not null default 10 check (target_reps between 1 and 100),
  target_weight  numeric(6,2) check (target_weight between 0 and 1000),
  rest_seconds   smallint not null default 90 check (rest_seconds between 0 and 900),
  notes          text check (char_length(notes) <= 500),
  created_at     timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.training_plans (id, user_id) on delete cascade
);

create index plan_exercises_plan_idx on public.plan_exercises (plan_id, position);
create index plan_exercises_exercise_idx on public.plan_exercises (exercise_id);
create index plan_exercises_user_idx on public.plan_exercises (user_id);

-- ---------------------------------------------------------------------
-- Trainingseinheiten (IDs werden im Client erzeugt -> idempotente Sync)
-- ---------------------------------------------------------------------
create table public.workout_sessions (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id           uuid references public.training_plans (id) on delete set null,
  name              text not null check (char_length(btrim(name)) between 1 and 100),
  started_at        timestamptz not null,
  ended_at          timestamptz not null,
  duration_seconds  integer not null default 0 check (duration_seconds between 0 and 86400),
  total_volume      numeric(12,2) not null default 0 check (total_volume >= 0),
  notes             text check (char_length(notes) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ended_at >= started_at),
  unique (id, user_id)
);

create index workout_sessions_user_started_idx on public.workout_sessions (user_id, started_at desc);
create index workout_sessions_plan_idx on public.workout_sessions (plan_id);
create trigger workout_sessions_updated_at before update on public.workout_sessions
  for each row execute function public.set_updated_at();

create table public.workout_exercises (
  id              uuid primary key,
  user_id         uuid not null default auth.uid(),
  session_id      uuid not null,
  exercise_id     uuid references public.exercises (id) on delete set null,
  exercise_name   text not null check (char_length(btrim(exercise_name)) between 1 and 100),
  primary_muscle  text not null check (primary_muscle = any (public.muscle_groups())),
  position        integer not null default 0 check (position >= 0),
  completed       boolean not null default false,
  notes           text check (char_length(notes) <= 500),
  created_at      timestamptz not null default now(),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade,
  unique (id, user_id)
);

create index workout_exercises_session_idx on public.workout_exercises (session_id, position);
create index workout_exercises_exercise_idx on public.workout_exercises (user_id, exercise_id);

create table public.workout_sets (
  id                    uuid primary key,
  user_id               uuid not null default auth.uid(),
  workout_exercise_id   uuid not null,
  position              integer not null default 0 check (position >= 0),
  weight                numeric(6,2) not null default 0 check (weight between 0 and 1000),
  reps                  smallint not null default 0 check (reps between 0 and 1000),
  completed             boolean not null default true,
  is_warmup             boolean not null default false,
  created_at            timestamptz not null default now(),
  foreign key (workout_exercise_id, user_id) references public.workout_exercises (id, user_id) on delete cascade
);

create index workout_sets_we_idx on public.workout_sets (workout_exercise_id, position);
create index workout_sets_user_idx on public.workout_sets (user_id);

-- ---------------------------------------------------------------------
-- Körpergewicht & Körpermaße (ein Eintrag pro Tag)
-- ---------------------------------------------------------------------
create table public.body_weight_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  weight      numeric(5,2) not null check (weight between 20 and 400),
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, date)
);

create trigger body_weight_entries_updated_at before update on public.body_weight_entries
  for each row execute function public.set_updated_at();

create table public.body_measurements (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date         date not null,
  neck         numeric(5,1) check (neck between 1 and 300),
  shoulders    numeric(5,1) check (shoulders between 1 and 300),
  chest        numeric(5,1) check (chest between 1 and 300),
  waist        numeric(5,1) check (waist between 1 and 300),
  hips         numeric(5,1) check (hips between 1 and 300),
  arm_left     numeric(5,1) check (arm_left between 1 and 300),
  arm_right    numeric(5,1) check (arm_right between 1 and 300),
  thigh_left   numeric(5,1) check (thigh_left between 1 and 300),
  thigh_right  numeric(5,1) check (thigh_right between 1 and 300),
  calf_left    numeric(5,1) check (calf_left between 1 and 300),
  calf_right   numeric(5,1) check (calf_right between 1 and 300),
  -- Individuelle Maße: [{"label": "Unterarm", "value": 31.5}, ...]
  custom       jsonb not null default '[]'::jsonb check (jsonb_typeof(custom) = 'array' and jsonb_array_length(custom) <= 20),
  note         text check (char_length(note) <= 300),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, date)
);

create trigger body_measurements_updated_at before update on public.body_measurements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Kalender (geplante Trainings & Ruhetage; absolvierte Trainings
-- ergeben sich aus workout_sessions)
-- ---------------------------------------------------------------------
create table public.calendar_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  type        text not null check (type in ('training','ruhetag')),
  plan_id     uuid references public.training_plans (id) on delete set null,
  title       text check (char_length(title) <= 100),
  note        text check (char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index calendar_events_user_date_idx on public.calendar_events (user_id, date);
create trigger calendar_events_updated_at before update on public.calendar_events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Ziele
-- ---------------------------------------------------------------------
create table public.personal_goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 100),
  goal_type      text not null check (goal_type in (
                   'koerpergewicht','uebung_gewicht','uebung_wiederholungen',
                   'trainings_pro_monat','trainings_pro_woche','individuell')),
  exercise_id    uuid references public.exercises (id) on delete set null,
  target_value   numeric(8,2) not null check (target_value >= 0),
  start_value    numeric(8,2) check (start_value >= 0),
  current_value  numeric(8,2) check (current_value >= 0),
  unit           text check (char_length(unit) <= 20),
  deadline       date,
  achieved_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (goal_type not in ('uebung_gewicht','uebung_wiederholungen') or exercise_id is not null)
);

create index personal_goals_user_idx on public.personal_goals (user_id);
create trigger personal_goals_updated_at before update on public.personal_goals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Persönliche Rekorde (Historie: jede Verbesserung = neue Zeile)
-- ---------------------------------------------------------------------
create table public.personal_records (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid(),
  exercise_id    uuid not null references public.exercises (id) on delete cascade,
  record_type    text not null check (record_type in ('max_gewicht','max_wiederholungen','geschaetztes_1rm','max_satzvolumen')),
  value          numeric(10,2) not null check (value >= 0),
  weight         numeric(6,2),
  reps           smallint,
  previous_value numeric(10,2),
  session_id     uuid not null,
  achieved_at    timestamptz not null,
  created_at     timestamptz not null default now(),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);

create index personal_records_lookup_idx on public.personal_records (user_id, exercise_id, record_type, value desc);
create index personal_records_session_idx on public.personal_records (session_id);

-- ---------------------------------------------------------------------
-- Fortschrittsbilder (Datei liegt im privaten Storage-Bucket)
-- ---------------------------------------------------------------------
create table public.progress_photos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  storage_path  text not null unique check (char_length(storage_path) <= 300),
  taken_on      date not null,
  pose          text not null default 'front' check (pose in ('front','seite','ruecken','sonstige')),
  note          text check (char_length(note) <= 300),
  created_at    timestamptz not null default now(),
  -- Pfad muss im Ordner des Nutzers liegen: <user_id>/<datei>
  check (split_part(storage_path, '/', 1) = user_id::text)
);

create index progress_photos_user_idx on public.progress_photos (user_id, taken_on desc);

-- ---------------------------------------------------------------------
-- Ernährung (mehrere Einträge pro Tag möglich, werden summiert)
-- ---------------------------------------------------------------------
create table public.nutrition_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  label       text check (char_length(label) <= 80),
  calories    integer not null default 0 check (calories between 0 and 20000),
  protein     numeric(6,1) not null default 0 check (protein between 0 and 2000),
  carbs       numeric(6,1) not null default 0 check (carbs between 0 and 2000),
  fat         numeric(6,1) not null default 0 check (fat between 0 and 2000),
  created_at  timestamptz not null default now()
);

create index nutrition_entries_user_date_idx on public.nutrition_entries (user_id, date);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles            enable row level security;
alter table public.exercises           enable row level security;
alter table public.training_plans      enable row level security;
alter table public.plan_exercises      enable row level security;
alter table public.workout_sessions    enable row level security;
alter table public.workout_exercises   enable row level security;
alter table public.workout_sets        enable row level security;
alter table public.body_weight_entries enable row level security;
alter table public.body_measurements   enable row level security;
alter table public.calendar_events     enable row level security;
alter table public.personal_goals      enable row level security;
alter table public.personal_records    enable row level security;
alter table public.progress_photos     enable row level security;
alter table public.nutrition_entries   enable row level security;

-- Profile: nur das eigene
create policy "profil lesen"   on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profil anlegen" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profil ändern"  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Übungen: globale lesbar, eigene voll verwaltbar
create policy "übungen lesen" on public.exercises for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "übungen anlegen" on public.exercises for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "übungen ändern" on public.exercises for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "übungen löschen" on public.exercises for delete to authenticated
  using (user_id = (select auth.uid()));

-- Generische "nur eigene Zeilen"-Policies für alle übrigen Tabellen
do $$
declare
  t text;
begin
  foreach t in array array[
    'training_plans','workout_sessions','workout_exercises','workout_sets',
    'body_weight_entries','body_measurements','calendar_events','personal_goals',
    'personal_records','progress_photos','nutrition_entries'
  ]
  loop
    execute format('create policy "eigene lesen" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "eigene anlegen" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "eigene ändern" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "eigene löschen" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- plan_exercises: zusätzlich darf nur eine sichtbare Übung verknüpft werden
create policy "eigene lesen" on public.plan_exercises for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigene anlegen" on public.plan_exercises for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.exercises e
                where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy "eigene ändern" on public.plan_exercises for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.exercises e
                where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy "eigene löschen" on public.plan_exercises for delete to authenticated
  using (user_id = (select auth.uid()));

-- Anonyme Nutzer bekommen gar keinen Tabellenzugriff
revoke all on all tables in schema public from anon;

-- =====================================================================
-- View für Statistiken: ein Satz pro Zeile mit Datum & Muskelgruppe.
-- security_invoker = true -> RLS der Basistabellen gilt weiterhin.
-- =====================================================================
create view public.workout_set_facts
with (security_invoker = true)
as
select
  s.id                as set_id,
  s.user_id,
  ws.id               as session_id,
  ws.started_at,
  ws.plan_id,
  we.id               as workout_exercise_id,
  we.exercise_id,
  we.exercise_name,
  we.primary_muscle,
  coalesce(e.secondary_muscles, '{}'::text[]) as secondary_muscles,
  s.position,
  s.weight,
  s.reps,
  s.is_warmup,
  (s.weight * s.reps)::numeric(12,2) as volume
from public.workout_sets s
join public.workout_exercises we on we.id = s.workout_exercise_id
join public.workout_sessions ws on ws.id = we.session_id
left join public.exercises e on e.id = we.exercise_id
where s.completed;

revoke all on public.workout_set_facts from anon;
grant select on public.workout_set_facts to authenticated;
