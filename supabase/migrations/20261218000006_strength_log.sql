-- =====================================================================
-- Kraft-Tagebuch: manuelle Einträge "an Tag X habe ich Y kg (× Z) geschafft".
-- Ergänzt die automatisch aus Trainings stammenden Sätze. Pro Übung und Tag
-- gibt es höchstens einen manuellen Eintrag (erneutes Speichern ersetzt ihn).
-- =====================================================================
create table public.strength_log (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id  uuid not null references public.exercises (id) on delete cascade,
  date         date not null default current_date,
  weight       numeric(6,2) not null check (weight between 0 and 2000),
  reps         integer check (reps between 1 and 1000),
  note         text check (char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, exercise_id, date)
);

create index strength_log_user_exercise_date on public.strength_log (user_id, exercise_id, date desc);

create trigger strength_log_updated_at before update on public.strength_log
  for each row execute function public.set_updated_at();

alter table public.strength_log enable row level security;

create policy "eigene lesen" on public.strength_log for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigene anlegen" on public.strength_log for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.exercises e
                where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy "eigene ändern" on public.strength_log for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.exercises e
                where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy "eigene löschen" on public.strength_log for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.strength_log from anon;
grant select, insert, update, delete on public.strength_log to authenticated;
