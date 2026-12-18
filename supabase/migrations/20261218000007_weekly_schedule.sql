-- =====================================================================
-- Feste Trainingstage: pro Wochentag ein Plan oder Ruhetag.
-- Der Kalender zeigt das für heute und alle kommenden Tage an; einzelne
-- Einträge in calendar_events gehen für ihr Datum vor.
-- weekday: 0 = Montag … 6 = Sonntag
-- =====================================================================
create table public.weekly_schedule (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  type        text not null check (type in ('training','ruhetag')),
  plan_id     uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, weekday),
  -- nur eigene Pläne; wird der Plan gelöscht, verschwindet der Tag
  foreign key (plan_id, user_id) references public.training_plans (id, user_id) on delete cascade,
  check ((type = 'training') = (plan_id is not null))
);

create trigger weekly_schedule_updated_at before update on public.weekly_schedule
  for each row execute function public.set_updated_at();

alter table public.weekly_schedule enable row level security;

create policy "eigene lesen" on public.weekly_schedule for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigene anlegen" on public.weekly_schedule for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "eigene ändern" on public.weekly_schedule for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "eigene löschen" on public.weekly_schedule for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.weekly_schedule from anon;
grant select, insert, update, delete on public.weekly_schedule to authenticated;
