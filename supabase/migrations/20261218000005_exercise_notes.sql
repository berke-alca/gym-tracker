-- =====================================================================
-- Persönliche Notizen pro Übung/Maschine: "Mein Gewicht" + freie Notiz
-- (z. B. Sitzhöhe, Maschinennummer). Funktioniert auch für Standardübungen,
-- deshalb eine eigene Tabelle statt Spalten in public.exercises.
-- =====================================================================
create table public.exercise_notes (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id     uuid not null references public.exercises (id) on delete cascade,
  working_weight  numeric(6,2) check (working_weight between 0 and 2000),
  note            text check (char_length(note) <= 500),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create trigger exercise_notes_updated_at before update on public.exercise_notes
  for each row execute function public.set_updated_at();

alter table public.exercise_notes enable row level security;

create policy "eigene lesen" on public.exercise_notes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigene anlegen" on public.exercise_notes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.exercises e
                where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy "eigene ändern" on public.exercise_notes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.exercises e
                where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy "eigene löschen" on public.exercise_notes for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.exercise_notes from anon;
grant select, insert, update, delete on public.exercise_notes to authenticated;
