-- Monitoring Centre, step 1 (owner's plan of 2 Jan 2027): the monitoring role, the day at a glance, the people who
-- join and leave, and the errors people meet.
--
-- * The role is the word 'sportech-monitoring' in admins.assigned_platforms. 'all' does not include it: the super
--   admin names each person.
-- * A monitor reads no table. Everything goes through the functions below, which give numbers, and a name only on an
--   error of an adult. A child is never named.

create or replace function private.is_monitor()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_super_admin() or (
    private.is_active_admin() and exists (
      select 1 from public.admins a
      where a.id = private.app_uid() and 'sportech-monitoring' = any (a.assigned_platforms)
    )
  );
$$;

-- An admin of at least one service. Somebody who only monitors gets nothing that was open to "any admin".
create or replace function private.is_service_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_super_admin() or (
    private.is_active_admin() and exists (
      select 1 from public.admins a
      where a.id = private.app_uid() and exists (select 1 from unnest(a.assigned_platforms) p where p <> 'sportech-monitoring')
    )
  );
$$;

create or replace function private.can_write_public_media(p_section text)
returns boolean language sql stable set search_path = '' as $$
  select case p_section
    when 'shop' then private.is_shop_admin()
    when 'talks' then private.is_podcast_admin() or private.is_educator()
    when 'innovations' then private.is_innovations_admin()
    when 'news' then private.is_innovations_admin() or private.is_education_admin()
    when 'branding' then private.is_service_admin()
    when 'education' then private.is_education_admin()
    else false
  end;
$$;

drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars delete own" on storage.objects for delete
  using (bucket_id = 'avatars'
         and ((storage.foldername(name))[1] = (select private.app_uid()) or (select private.is_service_admin())));

-- ---------------------------------------------------------------------
-- People who join and leave. A row says only what happened and when: never who.
-- ---------------------------------------------------------------------
create table private.people_log (
  id bigint generated always as identity primary key,
  happened_at timestamptz not null default now(),
  kind text not null check (kind in ('joined', 'left'))
);
create index people_log_time_idx on private.people_log (happened_at);
alter table private.people_log enable row level security;
revoke all on private.people_log from public, anon, authenticated;

create or replace function private.count_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into private.people_log (kind) values ('joined');
  elsif tg_op = 'DELETE' then
    if old.status is distinct from 'deleted' then insert into private.people_log (kind) values ('left'); end if;
  elsif new.status = 'deleted' and old.status is distinct from 'deleted' then
    insert into private.people_log (kind) values ('left');
  elsif old.status = 'deleted' and new.status is distinct from 'deleted' then
    insert into private.people_log (kind) values ('joined');
  end if;
  return null;
exception when others then
  return null; -- Counting must never stop somebody from joining or leaving.
end $$;
revoke all on function private.count_person() from public, anon, authenticated;

create trigger profiles_count_person after insert or delete or update of status on public.profiles
  for each row execute function private.count_person();

-- The people who are here now. Those who left before today were never counted.
insert into private.people_log (happened_at, kind)
select least(coalesce(p.created_at, now()), now()), 'joined' from public.profiles p where p.status is distinct from 'deleted';

-- ---------------------------------------------------------------------
-- When a message is late: so many working days later (Monday to Saturday, as on the contact page).
-- ---------------------------------------------------------------------
create or replace function private.working_days_after(p_from timestamptz, p_days integer)
returns timestamptz language plpgsql immutable set search_path = '' as $$
declare
  v_day timestamp := p_from at time zone 'Africa/Kampala';
  v_left integer := p_days;
begin
  while v_left > 0 loop
    v_day := v_day + interval '1 day';
    if extract(isodow from v_day) <> 7 then v_left := v_left - 1; end if;
  end loop;
  return v_day at time zone 'Africa/Kampala';
end $$;

-- A time for the counts: the clock of a visitor's device can be wrong.
create or replace function public.monitor_today()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_midnight timestamptz := date_trunc('day', now() at time zone 'Africa/Kampala') at time zone 'Africa/Kampala';
begin
  if not private.is_monitor() then raise exception 'Only the monitoring team can open this.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'at', now(),
    'errors', (select jsonb_build_object(
        'open', count(*) filter (where e.status <> 'done'),
        'serious', count(*) filter (where e.status <> 'done' and e.severity = 'error'),
        'today', count(*) filter (where e.created_at >= v_midnight))
      from public.error_reports e),
    'messages', (select jsonb_build_object(
        'waiting', count(*),
        'late', count(*) filter (where private.working_days_after(q.created_at, 2) < now()),
        'oldest', min(q.created_at))
      from public.enquiries q where q.status = 'new'),
    'questions', (select jsonb_build_object(
        'waiting', count(*),
        'late', count(*) filter (where private.working_days_after(i.created_at, 2) < now()),
        'oldest', min(i.created_at))
      from public.course_interactions i where i.status = 'open' and i.type is distinct from 'praise'),
    'parents', (select jsonb_build_object(
        'waiting', count(*),
        'late', count(*) filter (where private.working_days_after(coalesce(r.consented_at, r.created_at), 2) < now()),
        'oldest', min(coalesce(r.consented_at, r.created_at)))
      from public.parent_requests r where r.status = 'waiting'),
    'payments', (select jsonb_build_object(
        'stuck', count(*) filter (where p.status = 'pending' and p.created_at < now() - interval '1 hour' and p.created_at > now() - interval '7 days'),
        'failed', count(*) filter (where p.status = 'failed' and p.created_at >= now() - interval '1 day'),
        'refunds', count(*) filter (where p.status = 'refund_requested'))
      from public.payments p),
    'emails', (select jsonb_build_object(
        'stuck', count(*) filter (where m.status in ('waiting', 'sending') and m.created_at < now() - interval '30 minutes'),
        'failed', count(*) filter (where m.status = 'failed' and m.created_at >= now() - interval '1 day'))
      from public.email_queue m),
    'people', jsonb_build_object(
      'total', (select count(*) from public.profiles p where p.status is distinct from 'deleted'),
      'joined', (select count(*) from private.people_log l where l.kind = 'joined' and l.happened_at >= v_midnight),
      'left', (select count(*) from private.people_log l where l.kind = 'left' and l.happened_at >= v_midnight))
  );
end $$;

create or replace function public.monitor_people(p_unit text default 'day')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_steps integer := case p_unit when 'day' then 30 when 'month' then 12 when 'year' then 5 end;
  v_now timestamp := now() at time zone 'Africa/Kampala';
begin
  if not private.is_monitor() then raise exception 'Only the monitoring team can open this.' using errcode = '42501'; end if;
  if v_steps is null then raise exception 'Choose day, month or year.' using errcode = '22023'; end if;
  return jsonb_build_object(
    'unit', p_unit,
    'since', (select min(l.happened_at) from private.people_log l),
    'total', (select count(*) from public.profiles p where p.status is distinct from 'deleted'),
    'children', (select count(distinct r.child_user_id) from public.parent_requests r where r.status = 'approved' and r.child_user_id is not null),
    'active', (select jsonb_build_object(
        'day', count(distinct s.user_id) filter (where s.seen > now() - interval '1 day'),
        'week', count(distinct s.user_id) filter (where s.seen > now() - interval '7 days'),
        'month', count(distinct s.user_id) filter (where s.seen > now() - interval '30 days'))
      from (select x.user_id, greatest(x.created_at, x.refreshed_at at time zone 'UTC') seen from auth.sessions x) s),
    'steps', (select jsonb_agg(jsonb_build_object(
        'from', to_char(g.t, 'YYYY-MM-DD'),
        'joined', (select count(*) from private.people_log l where l.kind = 'joined'
                   and l.happened_at >= g.t at time zone 'Africa/Kampala' and l.happened_at < (g.t + ('1 ' || p_unit)::interval) at time zone 'Africa/Kampala'),
        'left', (select count(*) from private.people_log l where l.kind = 'left'
                   and l.happened_at >= g.t at time zone 'Africa/Kampala' and l.happened_at < (g.t + ('1 ' || p_unit)::interval) at time zone 'Africa/Kampala')
      ) order by g.t)
      from generate_series(date_trunc(p_unit, v_now) - (v_steps - 1) * ('1 ' || p_unit)::interval, date_trunc(p_unit, v_now), ('1 ' || p_unit)::interval) g(t))
  );
end $$;

-- ---------------------------------------------------------------------
-- The errors people meet: the open ones first, then the newest.
-- ---------------------------------------------------------------------
create or replace function private.monitor_error(e public.error_reports)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'severity', e.severity, 'status', e.status,
    'seen', e.user_message, 'fix', e.how_to_fix, 'details', e.technical_details, 'code', e.error_code,
    'place', e.location_label, 'section', substring(e.page_url from '[?&]section=([a-z-]+)'), 'screen', e.viewport,
    'times', e.occurrence_count, 'note', e.admin_notes, 'at', e.created_at, 'last', e.updated_at,
    'fixedAt', e.resolved_at, 'fixedBy', e.resolved_by,
    'who', case
      when e.user_id is null then 'visitor'
      when exists (select 1 from public.parent_requests r where r.child_app_uid = e.user_id and r.status <> 'grown') then 'child'
      else 'person' end,
    'email', case
      when e.user_id is null or exists (select 1 from public.parent_requests r where r.child_app_uid = e.user_id and r.status <> 'grown') then null
      else e.user_email end
  );
$$;
revoke all on function private.monitor_error(public.error_reports) from public, anon, authenticated;

create or replace function public.monitor_errors()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_monitor() then raise exception 'Only the monitoring team can open this.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(private.monitor_error(x.e) order by x.n) from (
    select e, row_number() over (order by (e.status = 'done'), e.updated_at desc, e.id) n from public.error_reports e
    order by n limit 300) x), '[]'::jsonb);
end $$;

create or replace function public.monitor_set_error(p_id text, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.error_reports;
begin
  if not private.is_monitor() then raise exception 'Only the monitoring team can do this.' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('open', 'in_progress', 'done') then raise exception 'Choose open, in progress or fixed.' using errcode = '22023'; end if;
  update public.error_reports e set
    status = p_status,
    admin_notes = case when p_note is null then e.admin_notes else nullif(left(btrim(p_note), 1000), '') end,
    resolved_at = case when p_status = 'done' then coalesce(e.resolved_at, now()) end,
    resolved_by = case when p_status = 'done' then coalesce(e.resolved_by, (select coalesce(nullif(p.display_name, ''), p.email) from public.profiles p where p.id = auth.uid()), 'Monitoring') end,
    updated_at = now()
  where e.id = p_id returning * into v_row;
  if v_row.id is null then raise exception 'This error report is no longer there.' using errcode = 'P0002'; end if;
  return private.monitor_error(v_row);
end $$;

revoke all on function public.monitor_today(), public.monitor_people(text), public.monitor_errors(), public.monitor_set_error(text, text, text) from public, anon;
grant execute on function public.monitor_today(), public.monitor_people(text), public.monitor_errors(), public.monitor_set_error(text, text, text) to authenticated;
