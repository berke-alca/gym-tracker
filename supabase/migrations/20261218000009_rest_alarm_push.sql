-- =====================================================================
-- Gym-Tracker: Push-Benachrichtigung, wenn die Satzpause abgelaufen ist
-- ---------------------------------------------------------------------
-- Ablauf:
--  1. Die App speichert pro Gerät ein Web-Push-Abo (push_subscriptions).
--  2. Beim Start der Satzpause setzt sie einen Wecker (rest_alarms, einer
--     pro Nutzer). Abbrechen/Überspringen löscht ihn, ±15 s verschiebt ihn.
--  3. pg_cron prüft alle 5 Sekunden, ob ein Wecker fällig ist, und ruft
--     nur dann die Edge Function „rest-alarm“ auf. Die holt sich die fälligen
--     Wecker (claim_due_rest_alarms) und schickt die Push-Nachricht.
-- Die VAPID-Schlüssel, die Projekt-URL und ein Aufruf-Token liegen im
-- Supabase Vault (siehe README), nicht im Repository.
-- =====================================================================

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));
-- Einfügen nur über save_push_subscription (ein Gerät kann den Nutzer wechseln)

create table public.rest_alarms (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  fire_at     timestamptz not null,
  label       text not null default '' check (char_length(label) <= 100),
  created_at  timestamptz not null default now()
);
create index rest_alarms_fire_idx on public.rest_alarms (fire_at);

alter table public.rest_alarms enable row level security;
create policy "rest_alarms_select_own" on public.rest_alarms
  for select to authenticated using (user_id = (select auth.uid()));
-- Schreiben nur über set_rest_alarm / clear_rest_alarm

-- Gerät für Push registrieren (oder einem anderen Konto neu zuordnen)
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end;
$$;

-- Pausen-Wecker setzen/verschieben (max. 1 Stunde in die Zukunft)
create or replace function public.set_rest_alarm(p_fire_at timestamptz, p_label text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet' using errcode = '42501';
  end if;
  if p_fire_at > now() + interval '1 hour' then
    raise exception 'Pause zu lang' using errcode = '22023';
  end if;
  if p_fire_at <= now() then
    delete from public.rest_alarms where user_id = auth.uid();
    return;
  end if;
  insert into public.rest_alarms (user_id, fire_at, label)
  values (auth.uid(), p_fire_at, left(coalesce(p_label, ''), 100))
  on conflict (user_id) do update set fire_at = excluded.fire_at, label = excluded.label, created_at = now();
end;
$$;

create or replace function public.clear_rest_alarm()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rest_alarms where user_id = auth.uid();
end;
$$;

-- Nur für die Edge Function (service_role): fällige Wecker holen und
-- dabei löschen – so wird jede Pause genau einmal gemeldet.
create or replace function public.claim_due_rest_alarms()
returns table (user_id uuid, label text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
    delete from public.rest_alarms a
    where a.fire_at <= now() + interval '1 second'
    returning a.user_id, a.label;
end;
$$;

-- Nur für die Edge Function: Schlüssel aus dem Vault lesen
create or replace function public.rest_alarm_config()
returns table (vapid_public text, vapid_private text, token text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query execute $q$
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'),
      (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private'),
      (select decrypted_secret from vault.decrypted_secrets where name = 'rest_alarm_token')
  $q$;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.set_rest_alarm(timestamptz, text) from public, anon;
revoke all on function public.clear_rest_alarm() from public, anon;
revoke all on function public.claim_due_rest_alarms() from public, anon, authenticated;
revoke all on function public.rest_alarm_config() from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.set_rest_alarm(timestamptz, text) to authenticated;
grant execute on function public.clear_rest_alarm() to authenticated;
grant execute on function public.claim_due_rest_alarms() to service_role;
grant execute on function public.rest_alarm_config() to service_role;

-- ---------------------------------------------------------------------
-- Zeitplan: alle 5 Sekunden prüfen, nur bei fälligen Weckern aufrufen.
-- Lokal (ohne pg_cron/pg_net) wird dieser Teil übersprungen.
-- ---------------------------------------------------------------------
do $do$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise notice 'pg_cron/pg_net nicht verfügbar – Pausen-Push-Zeitplan übersprungen';
    return;
  end if;

  create extension if not exists pg_net with schema extensions;
  create extension if not exists pg_cron;

  create or replace function public.dispatch_rest_alarms()
  returns void
  language plpgsql
  security definer
  set search_path = ''
  as $f$
  declare
    v_url text;
    v_token text;
  begin
    if not exists (select 1 from public.rest_alarms where fire_at <= now() + interval '1 second') then
      return;
    end if;
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'project_url'$q$ into v_url;
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'rest_alarm_token'$q$ into v_token;
    if v_url is null or v_token is null then
      return;
    end if;
    perform net.http_post(
      url := v_url || '/functions/v1/rest-alarm',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-rest-alarm-token', v_token),
      body := '{}'::jsonb
    );
  end;
  $f$;
  revoke all on function public.dispatch_rest_alarms() from public, anon, authenticated;

  perform cron.schedule('rest-alarms', '5 seconds', 'select public.dispatch_rest_alarms()');
  -- Protokoll der Cron-Läufe klein halten
  perform cron.schedule('cron-log-cleanup', '17 3 * * *', $c$delete from cron.job_run_details where end_time < now() - interval '1 day'$c$);
end;
$do$;
