-- Monitoring Centre, step 6 (owner's plan of 2 Jan 2027): the month report, the weekly email to the owner, the diary of
-- incidents and changes, and the launch checklist. Everything is a number, or was written by the team itself.

-- The numbers of some days, both days included. Money only for the owner; test payments never count.
create or replace function private.report_numbers(p_from date, p_to date, p_money boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a timestamptz := p_from::timestamp at time zone 'Africa/Kampala';
  b timestamptz := (p_to + 1)::timestamp at time zone 'Africa/Kampala';
  -- Visits are kept for 90 days, and counted only since a certain day.
  v_since date := (select min(u.on_day) from private.use_counts u);
  v_use boolean := coalesce(p_to >= v_since, false) and p_from >= private.uganda_today() - 90;
begin
  return jsonb_build_object(
    'joined', (select count(*) from private.people_log l where l.kind = 'joined' and l.happened_at >= a and l.happened_at < b),
    'left', (select count(*) from private.people_log l where l.kind = 'left' and l.happened_at >= a and l.happened_at < b),
    'accounts', (select count(*) from public.profiles p where p.status is distinct from 'deleted')
      - (select count(*) filter (where l.kind = 'joined') - count(*) filter (where l.kind = 'left') from private.people_log l where l.happened_at >= b),
    'enrolled', (select count(*) from public.enrolments e where e.status in ('active', 'completed') and e.enrolled_at >= a and e.enrolled_at < b),
    'lessons', (select count(*) from public.progress p where p.completed_at >= a and p.completed_at < b),
    'certificates', (select count(*) from public.certificates c where c.status = 'active' and c.issued_at >= p_from::text and c.issued_at < (p_to + 1)::text),
    'orders', (select count(*) from public.orders o where o.order_status <> 'cancelled' and o.created_at >= a and o.created_at < b),
    'paid', (select count(*) from public.payments p where p.provider_mode = 'live' and p.paid_at >= a and p.paid_at < b),
    'refunds', (select count(*) from public.payments p where p.provider_mode = 'live' and p.refunded_at >= a and p.refunded_at < b),
    'messages', (select count(*) from public.enquiries q where q.created_at >= a and q.created_at < b),
    'answered', (select count(distinct h.enquiry_id) from private.help_entries h where h.kind = 'answer' and h.at >= a and h.at < b),
    'late', (select count(*) from public.enquiries q join private.help_cases c on c.enquiry_id = q.id
              where q.created_at >= a and q.created_at < b and private.working_days_after(q.created_at, 2) < coalesce(c.first_answer_at, c.closed_at, now())),
    'errors', (select count(*) from public.error_reports e where e.created_at >= a and e.created_at < b),
    'security', (select count(*) from private.security_events e where e.shown and e.first_at >= a and e.first_at < b),
    'surveys', (select count(*) from private.survey_answers s where s.on_day between p_from and p_to))
  || case when v_use then jsonb_build_object(
    'visits', (select coalesce(sum(u.n), 0) from private.use_counts u where u.kind = 'visit' and u.on_day between p_from and p_to),
    'visitors', (select coalesce(sum(u.n), 0) from private.use_counts u where u.kind = 'device' and u.on_day between p_from and p_to and (u.name = 'new' or u.on_day - substr(u.name, 2)::integer < p_from)))
    else '{}'::jsonb end
  || case when v_use and v_since > p_from then jsonb_build_object('visitsSince', v_since) else '{}'::jsonb end
  || case when p_money then jsonb_build_object('money', (select coalesce(sum(p.amount), 0) from public.payments p where p.provider_mode = 'live' and p.currency = 'UGX' and p.paid_at >= a and p.paid_at < b)) else '{}'::jsonb end;
end $$;
revoke all on function private.report_numbers(date, date, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- The diary
-- ---------------------------------------------------------------------
create table private.diary (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('incident', 'change')),
  title text not null check (char_length(title) between 3 and 120),
  on_day date not null,
  what text not null default '' check (char_length(what) <= 2000),
  -- incident: why it happened, what solved it, how it is prevented. change: cause = why, fix = what we hope, prevent = what came out.
  cause text not null default '' check (char_length(cause) <= 2000),
  fix text not null default '' check (char_length(fix) <= 2000),
  prevent text not null default '' check (char_length(prevent) <= 2000),
  solved_on date,
  -- Somebody may have seen personal data of other people. The law asks to tell the Personal Data Protection Office.
  leak boolean not null default false,
  office_on date,
  by_name text not null,
  at timestamptz not null default now(),
  changed_by text,
  changed_at timestamptz
);
create index diary_day_idx on private.diary (on_day desc, id desc);
create table private.launch_done (id text primary key check (id ~ '^[a-z_]{2,40}$'), by_name text not null, at timestamptz not null default now());
alter table private.diary enable row level security;
alter table private.launch_done enable row level security;
revoke all on private.diary, private.launch_done from public, anon, authenticated;

create or replace function public.monitor_diary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return jsonb_build_object('mayDelete', private.is_super_admin(), 'entries', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'day', d.on_day, 'what', d.what, 'cause', d.cause, 'fix', d.fix, 'prevent', d.prevent,
      'solvedOn', d.solved_on, 'leak', d.leak, 'officeOn', d.office_on, 'by', d.by_name, 'at', d.at, 'changedBy', d.changed_by, 'changedAt', d.changed_at) order by d.on_day desc, d.id desc)
    from (select * from private.diary x order by x.on_day desc, x.id desc limit 300) d), '[]'::jsonb));
end $$;

create or replace function private.diary_day(p text)
returns date language sql immutable set search_path = '' as $$ select case when p ~ '^\d{4}-\d{2}-\d{2}$' then p::date end $$;
revoke all on function private.diary_day(text) from public, anon, authenticated;

create or replace function public.monitor_diary_save(p_id bigint, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d private.diary;
  v_day date := private.diary_day(p ->> 'day');
  v_title text := btrim(coalesce(p ->> 'title', ''));
  v_leak boolean := p ->> 'kind' = 'incident' and coalesce(p -> 'leak' = 'true'::jsonb, false);
  v_was boolean := false;
begin
  perform private.need_monitor();
  if coalesce(p ->> 'kind', '') not in ('incident', 'change') then raise exception 'Please choose incident or change.' using errcode = '22023'; end if;
  if char_length(v_title) not between 3 and 120 then raise exception 'Please write a title of 3 to 120 characters.' using errcode = '22023'; end if;
  if v_day is null or v_day > private.uganda_today() or v_day < date '2026-01-01' then raise exception 'Please choose the day. It cannot be in the future.' using errcode = '22023'; end if;
  if greatest(char_length(p ->> 'what'), char_length(p ->> 'cause'), char_length(p ->> 'fix'), char_length(p ->> 'prevent')) > 2000 then raise exception 'Each text can have up to 2000 characters.' using errcode = '22023'; end if;
  if p_id is null then
    insert into private.diary (kind, title, on_day, by_name) values (p ->> 'kind', v_title, v_day, private.my_name()) returning * into d;
  else
    select * into d from private.diary x where x.id = p_id for update;
    if d.id is null then raise exception 'This entry is no longer there.' using errcode = 'P0002'; end if;
    v_was := d.leak;
  end if;
  update private.diary x set title = v_title, on_day = v_day, what = btrim(coalesce(p ->> 'what', '')), cause = btrim(coalesce(p ->> 'cause', '')), fix = btrim(coalesce(p ->> 'fix', '')), prevent = btrim(coalesce(p ->> 'prevent', '')),
    solved_on = case when x.kind = 'incident' then private.diary_day(p ->> 'solvedOn') end, leak = v_leak and x.kind = 'incident', office_on = case when v_leak then private.diary_day(p ->> 'officeOn') end,
    changed_by = case when p_id is null then null else private.my_name() end, changed_at = case when p_id is null then null else now() end
  where x.id = d.id returning * into d;
  if d.leak and not v_was and not private.is_super_admin() then insert into public.email_queue (kind, source_id, user_id) values ('owner_leak', d.id::text, 'owner'); end if;
  return public.monitor_diary();
end $$;

create or replace function public.monitor_diary_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  if not private.is_super_admin() then raise exception 'Only the super admin can delete an entry.' using errcode = '42501'; end if;
  delete from private.diary d where d.id = p_id;
  return public.monitor_diary();
end $$;

-- The 14 days before a change, and the 14 days from it. Null while they are not over.
create or replace function public.monitor_diary_compare(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d private.diary;
begin
  perform private.need_monitor();
  select * into d from private.diary x where x.id = p_id and x.kind = 'change';
  if d.id is null then raise exception 'This entry is no longer there.' using errcode = 'P0002'; end if;
  if d.on_day + 14 > private.uganda_today() then return jsonb_build_object('readyOn', d.on_day + 14); end if;
  return jsonb_build_object('before', private.report_numbers(d.on_day - 14, d.on_day - 1, private.is_super_admin()), 'after', private.report_numbers(d.on_day, d.on_day + 13, private.is_super_admin()));
end $$;

-- ---------------------------------------------------------------------
-- The month report
-- ---------------------------------------------------------------------
create or replace function public.monitor_report(p_month date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := private.uganda_today();
  v_from date := date_trunc('month', coalesce(p_month, v_today))::date;
  v_to date;
  v_owner boolean := private.is_super_admin();
  v_start date := date_trunc('month', (select min(l.happened_at) from private.people_log l) at time zone 'Africa/Kampala')::date;
begin
  perform private.need_monitor();
  v_from := least(v_from, date_trunc('month', v_today)::date);
  v_to := (v_from + interval '1 month - 1 day')::date;
  return jsonb_build_object('month', v_from, 'start', coalesce(v_start, v_from), 'running', v_to >= v_today, 'until', least(v_to, v_today),
    'now', private.report_numbers(v_from, v_to, v_owner),
    -- A month that is not over is not compared with a whole one.
    'before', case when v_to < v_today and v_from > v_start then private.report_numbers((v_from - interval '1 month')::date, v_from - 1, v_owner) end,
    'diary', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'title', d.title, 'day', d.on_day, 'solvedOn', d.solved_on) order by d.on_day, d.id) from private.diary d where d.on_day between v_from and v_to), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------
-- The launch checklist: what the application can check itself, and who ticked the rest
-- ---------------------------------------------------------------------
create or replace function public.monitor_launch()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return jsonb_build_object(
    'done', coalesce((select jsonb_object_agg(l.id, jsonb_build_object('by', l.by_name, 'at', l.at)) from private.launch_done l), '{}'::jsonb),
    'courses', (select count(*) from public.courses c where c.publication_status = 'published'),
    'coursesEmpty', (select count(*) from public.courses c where c.publication_status = 'published' and not exists (select 1 from public.lessons l where l.course_id = c.id)),
    'coursesNoPrice', (select count(*) from public.courses c where c.publication_status = 'published' and c.is_free is not true and coalesce(c.price_ugx, 0) <= 0),
    'products', (select count(*) from public.products p where p.is_active),
    'delivery', (select count(*) from public.pickup_locations p where p.is_active is not false) + (select count(*) from public.shop_delivery_zones z where z.is_active),
    'episodes', (select count(*) from public.sportech_talks),
    'ownerTwoStep', exists (select 1 from auth.mfa_factors f join auth.users u on u.id = f.user_id join private.super_admin_emails s on s.email = lower(u.email) where f.status::text = 'verified'),
    'team', (select count(*) from public.admins a where 'sportech-monitoring' = any (a.assigned_platforms) and coalesce(a.status, 'active') = 'active'),
    'errors', (select count(*) from public.error_reports e where e.status <> 'done' and e.severity = 'error'),
    'urgent', (select count(*) from public.enquiries q join private.help_cases c on c.enquiry_id = q.id where c.urgent and q.status in ('new', 'in_review')),
    'security', (select count(*) from private.security_events s where s.shown and s.done_at is null and s.kind <> 'wrong_password'),
    'emailsSent', (select count(*) from public.email_queue m where m.status = 'sent' and m.sent_at > now() - interval '30 days'),
    'emailsBad', (select count(*) from public.email_queue m where (m.status = 'failed' and m.created_at > now() - interval '7 days') or (m.status in ('waiting', 'sending') and m.created_at < now() - interval '30 minutes')),
    'livePayments', (select count(*) from public.payments p where p.provider_mode = 'live' and p.paid_at is not null),
    'liveRefunds', (select count(*) from public.payments p where p.provider_mode = 'live' and p.status = 'refunded'));
end $$;

create or replace function public.monitor_launch_tick(p_id text, p_done boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  if p_done then insert into private.launch_done (id, by_name) values (p_id, private.my_name()) on conflict (id) do nothing;
  else delete from private.launch_done l where l.id = p_id; end if;
  return public.monitor_launch();
end $$;

revoke all on function public.monitor_diary(), public.monitor_diary_save(bigint, jsonb), public.monitor_diary_delete(bigint), public.monitor_diary_compare(bigint), public.monitor_report(date), public.monitor_launch(), public.monitor_launch_tick(text, boolean) from public, anon;
grant execute on function public.monitor_diary(), public.monitor_diary_save(bigint, jsonb), public.monitor_diary_delete(bigint), public.monitor_diary_compare(bigint), public.monitor_report(date), public.monitor_launch(), public.monitor_launch_tick(text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- The weekly email: every Monday from 7 in the morning, about the seven days before
-- ---------------------------------------------------------------------
alter table public.email_queue drop constraint email_queue_kind_check;
alter table public.email_queue add constraint email_queue_kind_check check (kind in (
  'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched', 'order_delivered', 'order_cancelled', 'course_requested', 'course_opened', 'owner_order', 'owner_course',
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent', 'parent_renew', 'parent_closed', 'parent_grown', 'child_grown', 'owner_question', 'question_received',
  'fitness_paid', 'fitness_given', 'fitness_refunded', 'owner_fitness', 'fitness_waiting', 'fitness_approved', 'fitness_returned', 'question_answer', 'desk_alert',
  'account_paused', 'account_opened', 'owner_pause', 'owner_security', 'owner_week', 'owner_leak'));

create or replace function private.queue_week(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Africa/Kampala';
begin
  if extract(isodow from v_local) <> 1 or v_local::time < time '07:00' then return; end if;
  if exists (select 1 from public.email_queue q where q.kind = 'owner_week' and q.source_id = v_local::date::text) then return; end if;
  insert into public.email_queue (kind, source_id, user_id) values ('owner_week', v_local::date::text, 'owner');
exception when others then
  raise warning 'weekly email not queued: %', sqlerrm; -- The other emails go on.
end $$;
revoke all on function private.queue_week(timestamptz) from public, anon, authenticated;

create or replace function private.week_details(p_monday date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('from', p_monday - 7, 'to', p_monday - 1, 'now', private.report_numbers(p_monday - 7, p_monday - 1, true), 'before', private.report_numbers(p_monday - 14, p_monday - 8, true),
    'waiting', jsonb_build_object(
      'messages', (select count(*) from public.enquiries q where q.status in ('new', 'in_review')),
      'parents', (select count(*) from public.parent_requests r where r.status = 'waiting'),
      'questions', (select count(*) from public.course_interactions i where i.status = 'open' and i.type is distinct from 'praise'),
      'errors', (select count(*) from public.error_reports e where e.status <> 'done' and e.severity = 'error'),
      'security', (select count(*) from private.security_events s where s.shown and s.done_at is null),
      'refunds', (select count(*) from public.payments p where p.status = 'refund_requested')));
$$;
revoke all on function private.week_details(date) from public, anon, authenticated;

do $patch$
declare
  r record;
  f text;
begin
  for r in select * from (values
    ($x$  perform private.clean_security();$x$, $x$  perform private.clean_security();
  perform private.queue_week();$x$),
    ($x$    elsif q.kind = 'owner_security' then$x$, $x$    elsif q.kind = 'owner_week' then
      v_details := private.week_details(q.source_id::date);
    elsif q.kind = 'owner_leak' then
      -- The text stays in the Monitoring Centre.
      select jsonb_build_object('by', coalesce(d.changed_by, d.by_name)) into v_details from private.diary d where d.id::text = q.source_id and d.leak;
    elsif q.kind = 'owner_security' then$x$)
  ) v(old_text, new_text) loop
    f := pg_get_functiondef('public.email_queue_take(integer)'::regprocedure);
    if (length(f) - length(replace(f, r.old_text, ''))) <> length(r.old_text) then raise exception 'email_queue_take is not as expected'; end if;
    execute replace(f, r.old_text, r.new_text);
  end loop;
end $patch$;
