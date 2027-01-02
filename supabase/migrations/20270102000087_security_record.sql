-- Monitoring Centre, step 4 (owner's wishes of 2 Jan 2027): security events, the admin record, and pausing an account.
--
-- * private.admin_record: who changed a price, a right, a mark, a payment… Written by triggers, kept for one year.
--   Nobody can change or delete a line, not even the super admin. A monitor sees no marks and no names of learners.
-- * private.security_events: many wrong passwords, a staff sign-in from a new country, new rights, very many changes.
--   No IP address is kept. The country is kept with wrong sign-ins, and for the sign-ins of people who work here.
-- * A monitor can pause an account with a written reason, but never the super admin, an admin, a child or themselves.
--   The super admin can also pause an admin (owner's wish). The person and the owner get an email.

create table private.admin_record (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  -- Null: changed outside the application (by the server or directly in Supabase).
  actor text,
  actor_name text not null,
  area text not null check (area in ('right', 'account', 'price', 'course', 'product', 'payment', 'access', 'mark', 'document', 'parent')),
  action text not null check (action in ('added', 'changed', 'removed')),
  source text not null,
  title text not null default '',
  -- The learner it is about; the name is looked up when reading, so it goes with the account.
  person text,
  before jsonb not null default '{}',
  after jsonb not null default '{}'
);
create index admin_record_area_idx on private.admin_record (area, id desc);
create index admin_record_actor_idx on private.admin_record (actor, at desc);

create table private.security_events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('wrong_password', 'wrong_code', 'many_accounts', 'new_country', 'new_right', 'many_changes')),
  ident text not null default '',
  person text,
  country text check (country ~ '^[A-Z0-9]{2}$'),
  times integer not null default 1,
  on_day date not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  -- False while it is too small to mean anything, such as two wrong passwords.
  shown boolean not null,
  done_at timestamptz,
  done_by text,
  note text check (char_length(note) <= 1000),
  unique (kind, ident, on_day)
);
create index security_events_open_idx on private.security_events (last_at desc) where shown and done_at is null;

-- The countries from which each person of the staff signed in before.
create table private.staff_places (person text not null, country text not null, first_at timestamptz not null default now(), primary key (person, country));

create table private.account_pauses (
  id bigint generated always as identity primary key,
  person text not null,
  reason text not null check (char_length(reason) between 10 and 1000),
  by_uid text not null,
  by_name text not null,
  by_owner boolean not null,
  at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by text,
  end_reason text check (char_length(end_reason) <= 1000)
);
create unique index account_pauses_open_idx on private.account_pauses (person) where ended_at is null;

alter table private.admin_record enable row level security;
alter table private.security_events enable row level security;
alter table private.staff_places enable row level security;
alter table private.account_pauses enable row level security;
revoke all on private.admin_record, private.security_events, private.staff_places, private.account_pauses from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- The record cannot be changed. Only the yearly cleaning below removes old lines.
-- ---------------------------------------------------------------------
create or replace function private.keep_admin_record()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and old.at < now() - interval '1 year' then return old; end if;
  raise exception 'The admin record cannot be changed.' using errcode = '42501';
end $$;
revoke all on function private.keep_admin_record() from public, anon, authenticated;
create trigger admin_record_keep before update or delete on private.admin_record for each row execute function private.keep_admin_record();
create trigger admin_record_keep_all before truncate on private.admin_record for each statement execute function private.keep_admin_record();

create or replace function private.clean_security()
returns void language sql security definer set search_path = '' as $$
  delete from private.admin_record where id in (select r.id from private.admin_record r where r.id < (select max(m.id) from private.admin_record m) and r.at < now() - interval '1 year' order by r.id limit 500);
  delete from private.security_events e where e.on_day < private.uganda_today() - 365 or (not e.shown and e.on_day < private.uganda_today() - 7);
$$;
revoke all on function private.clean_security() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Security events
-- ---------------------------------------------------------------------
create or replace function private.tell_owner_security(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- An email that cannot be queued never undoes the event or the record.
  if (select count(*) from public.email_queue q where q.kind = 'owner_security' and q.created_at > now() - interval '1 day') < 10 then
    insert into public.email_queue (kind, source_id, user_id) values ('owner_security', p_id::text, 'owner');
  end if;
exception when others then
  raise warning 'security email not queued: %', sqlerrm;
end $$;
revoke all on function private.tell_owner_security(bigint) from public, anon, authenticated;

create or replace function private.add_security_event(p_kind text, p_ident text, p_person text, p_country text, p_show_from integer default 1)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  e private.security_events;
begin
  insert into private.security_events as x (kind, ident, person, country, on_day, shown)
  values (p_kind, coalesce(p_ident, ''), p_person, p_country, private.uganda_today(), p_show_from <= 1)
  on conflict (kind, ident, on_day) do update set times = x.times + 1, last_at = now(), country = coalesce(excluded.country, x.country), shown = x.shown or x.times + 1 >= p_show_from
  returning * into e;
  -- One email a day for the same thing, when it is first shown. Wrong passwords happen often and wait in the Monitoring Centre.
  if e.times = greatest(p_show_from, 1) and e.kind <> 'wrong_password' then perform private.tell_owner_security(e.id); end if;
  return e.id;
end $$;
revoke all on function private.add_security_event(text, text, text, text, integer) from public, anon, authenticated;

-- The same short code of an address as hashIdentifierForThrottle() in src/utils/authSecurity.ts.
create or replace function private.sign_in_code(p text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  t text := lower(btrim(coalesce(p, '')));
  h1 bigint := 2166136261;
  h2 bigint := 2654435769;
  c integer;
  n bigint;
  v_part text;
  v_out text := 'id';
begin
  for i in 1..char_length(t) loop
    c := ascii(substr(t, i, 1));
    h1 := ((h1 # c) * 16777619) & 4294967295;
    h2 := h2 # (c + i - 1);
    h2 := (((h2 * 34283) & 65535) * 65536 + h2 * 51819) & 4294967295;
  end loop;
  foreach n in array array[h1, h2] loop
    v_part := case when n = 0 then '0' else '' end;
    while n > 0 loop
      v_part := substr('0123456789abcdefghijklmnopqrstuvwxyz', (n % 36)::integer + 1, 1) || v_part;
      n := n / 36;
    end loop;
    v_out := v_out || '_' || v_part;
  end loop;
  return v_out;
end $$;
revoke all on function private.sign_in_code(text) from public, anon, authenticated;

-- Called by the Worker only. What a browser tells is never trusted more than as a hint: it can add an event, nothing else.
create or replace function public.security_event_add(p_kind text, p_ident text default null, p_person text default null, p_country text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_country text := case when upper(p_country) ~ '^[A-Z0-9]{2}$' and upper(p_country) <> 'XX' then upper(p_country) end;
  v_id bigint;
  v_from integer;
begin
  if p_kind in ('wrong_password', 'wrong_code') then
    if coalesce(p_ident, '') !~ '^id_[0-9a-z]{1,8}_[0-9a-z]{1,8}$' then return; end if;
    if (select count(*) from private.security_events e where e.on_day = private.uganda_today()) >= 1000 then return; end if;
    v_from := case p_kind when 'wrong_password' then 5 else 3 end;
    v_id := private.add_security_event(p_kind, p_ident, null, v_country, v_from);
    update private.security_events e set person = (select p.app_uid from public.profiles p where private.sign_in_code(p.email) = p_ident or private.sign_in_code(p.username) = p_ident limit 1)
     where e.id = v_id and e.times = v_from;
  elsif p_kind = 'many_accounts' then
    perform private.add_security_event(p_kind, coalesce(v_country, ''), null, v_country);
  elsif p_kind = 'staff_sign_in' and v_country is not null then
    select p.app_uid into p_person from public.profiles p where p.id::text = p_person or p.app_uid = p_person limit 1;
    if not exists (select 1 from public.admins a where a.id = p_person) and not exists (select 1 from public.educators d where d.id = p_person)
       and not exists (select 1 from public.profiles p join private.super_admin_emails s on s.email = lower(p.email) where p.app_uid = p_person) then return; end if;
    if exists (select 1 from private.staff_places s where s.person = p_person) and not exists (select 1 from private.staff_places s where s.person = p_person and s.country = v_country) then
      perform private.add_security_event('new_country', p_person || ':' || v_country, p_person, v_country);
    end if;
    insert into private.staff_places (person, country) values (p_person, v_country) on conflict do nothing;
  end if;
end $$;
revoke all on function public.security_event_add(text, text, text, text) from public, anon, authenticated;
grant execute on function public.security_event_add(text, text, text, text) to service_role;

-- ---------------------------------------------------------------------
-- The admin record
-- Arguments of the trigger: area, watched columns, column of the title, column of the learner,
-- 'always' = also when it was changed outside the application.
-- ---------------------------------------------------------------------
create or replace function private.watched(p_row jsonb, p_columns text)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(c, v), '{}'::jsonb) from (
    select c, case when c = 'module_prices' then (
        select jsonb_object_agg(coalesce(m ->> 'title', m ->> 'id', '?'), m -> 'priceUgx') from jsonb_array_elements(case when jsonb_typeof(p_row -> 'modules') = 'array' then p_row -> 'modules' else '[]'::jsonb end) m where m ? 'priceUgx')
      else p_row -> c end v from unnest(string_to_array(p_columns, ',')) c) x where v is not null and v <> 'null'::jsonb;
$$;
revoke all on function private.watched(jsonb, text) from public, anon, authenticated;

create or replace function private.record_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
  v_row jsonb := case when tg_op = 'DELETE' then v_old else v_new end;
  v_before jsonb := private.watched(v_old, tg_argv[1]);
  v_after jsonb := private.watched(v_new, tg_argv[1]);
  v_actor text := private.app_uid();
  v_person text := nullif(v_row ->> tg_argv[3], '');
  v_title text := left(coalesce(v_row ->> tg_argv[2], ''), 200);
  v_staff boolean := auth.uid() is not null and (private.is_active_admin() or private.is_educator());
begin
  if auth.uid() is null and tg_argv[4] <> 'always' then return null; end if;
  if auth.uid() is not null and not v_staff then return null; end if;
  -- One's own account, and the learners' own profile changes, are not admin work.
  if tg_table_name = 'profiles' and v_person = v_actor then return null; end if;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(k, v_before -> k) filter (where v_before ? k), '{}'), coalesce(jsonb_object_agg(k, v_after -> k) filter (where v_after ? k), '{}')
      into v_before, v_after
      from (select jsonb_object_keys(v_before || v_after) k) x where v_before -> k is distinct from v_after -> k;
    if v_before = '{}' and v_after = '{}' then return null; end if;
    -- Pausing an admin is one line (of the account), not two.
    if tg_table_name = 'admins' and coalesce(current_setting('sportech.pause', true), '') = 'on' then return null; end if;
  end if;
  insert into private.admin_record (actor, actor_name, area, action, source, title, person, before, after)
  values (v_actor, case when auth.uid() is null then 'Outside the application' else private.my_name() end, tg_argv[0],
          case tg_op when 'INSERT' then 'added' when 'DELETE' then 'removed' else 'changed' end, tg_table_name, v_title, v_person, v_before, v_after);
  -- A new admin, more rights, or a new super admin: the owner hears about it at once. A problem here keeps the line above.
  begin
  if (tg_table_name = 'super_admin_emails' and tg_op = 'INSERT')
     or (tg_table_name = 'admins' and tg_op <> 'DELETE' and (tg_op = 'INSERT' or v_after ? 'admin_tier' or exists (
           select 1 from jsonb_array_elements(coalesce(v_after -> 'assigned_platforms', '[]')) p where not coalesce(v_before -> 'assigned_platforms', '[]') @> jsonb_build_array(p)))) then
    perform private.add_security_event('new_right', coalesce(v_row ->> 'id', 'owner') || ':' || to_char(now(), 'HH24MISSUS'), v_row ->> 'id', null);
  end if;
  if v_actor is not null and not private.is_super_admin() and (select count(*) from private.admin_record r where r.actor = v_actor and r.at > now() - interval '1 hour') = 50 then
    perform private.add_security_event('many_changes', v_actor, v_actor, null);
  end if;
  exception when others then
    raise warning 'security event not written: %', sqlerrm;
  end;
  return null;
exception when others then
  raise warning 'admin record not written: %', sqlerrm; -- The work of an admin is never stopped by the record.
  return null;
end $$;
revoke all on function private.record_change() from public, anon, authenticated;

create trigger z_record after insert or delete or update on private.super_admin_emails for each row execute function private.record_change('right', 'email', 'email', '', 'always');
create trigger z_record after insert or delete or update on public.admins for each row execute function private.record_change('right', 'status,admin_tier,assigned_platforms,assigned_services,can_download_content', 'display_name', '', 'always');
create trigger z_record after insert or delete or update on public.educators for each row execute function private.record_change('right', 'status,assigned_services', 'display_name', '', '');
create trigger z_record after delete or update of status, role on public.profiles for each row execute function private.record_change('account', 'status,role', '', 'app_uid', '');
create trigger z_record after insert or delete or update of price_ugx, price_usd, is_free, modules on public.courses for each row execute function private.record_change('price', 'price_ugx,price_usd,is_free,module_prices', 'title', '', 'always');
create trigger z_record_state after update of publication_status, grading_scheme on public.courses for each row execute function private.record_change('course', 'publication_status,grading_scheme', 'title', '', '');
create trigger z_record after insert or delete or update of price, is_active on public.products for each row execute function private.record_change('product', 'price,is_active', 'name', '', '');
create trigger z_record after insert or delete or update of fee, is_active on public.shop_delivery_zones for each row execute function private.record_change('price', 'fee,is_active', 'name', '', '');
create trigger z_record after delete or update of status, refund_reason on public.payments for each row execute function private.record_change('payment', 'status,refund_reason', 'description', 'user_id', '');
create trigger z_record after delete or update of order_status, payment_status, total_amount on public.orders for each row execute function private.record_change('payment', 'order_status,payment_status,total_amount', 'order_number', 'customer_id', '');
create trigger z_record after insert or delete or update of status, access_scope, paid_unit_ids, paid_amount_ugx on public.enrolments for each row execute function private.record_change('access', 'status,access_scope,paid_unit_ids,paid_amount_ugx', 'course_title', 'user_id', '');
create trigger z_record after delete or update of score, grade_letter, grade_approval_status on public.submissions for each row execute function private.record_change('mark', 'score,grade_letter,grade_approval_status', 'material_title', 'user_id', '');
create trigger z_record after delete or update of state, marks on private.final_papers for each row execute function private.record_change('mark', 'state,marks', 'module_id', 'user_id', '');
create trigger z_record after insert or delete on private.final_permits for each row execute function private.record_change('mark', 'module_id', 'module_id', 'user_id', '');
create trigger z_record after insert or delete or update of status on public.certificates for each row execute function private.record_change('document', 'status,revoked_reason', 'course_title', 'user_id', '');
create trigger z_record after insert or delete or update of status on public.transcripts for each row execute function private.record_change('document', 'status,revoked_reason', 'scope_label', 'user_id', '');
-- Of a parent's request only the decision, never a name.
create trigger z_record after delete or update of status on public.parent_requests for each row execute function private.record_change('parent', 'status', '', '', '');

-- ---------------------------------------------------------------------
-- Pausing an account
-- ---------------------------------------------------------------------
-- While a pause stands, only account_resume or the super admin ends it. Removing the account is still possible.
create or replace function private.keep_pause()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('sportech.pause', true), '') <> 'on' and exists (select 1 from private.account_pauses a where a.person = old.app_uid and a.ended_at is null) then
    if new.status is distinct from 'deleted' and not private.is_super_admin() and not private.is_trusted_backend() then
      perform private.deny('This account was paused by the monitoring team. Ask them to open it again.');
    end if;
    update private.account_pauses a set ended_at = now(), ended_by = private.my_name(), end_reason = 'Changed on another page' where a.person = old.app_uid and a.ended_at is null;
  end if;
  return new;
end $$;
revoke all on function private.keep_pause() from public, anon, authenticated;
create trigger profiles_keep_pause before update of status on public.profiles for each row when (old.status = 'suspended' and new.status is distinct from 'suspended') execute function private.keep_pause();

create or replace function private.forget_security_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.account_pauses where person = old.app_uid;
  delete from private.staff_places where person = old.app_uid;
  update private.security_events set person = null where person = old.app_uid;
  return null;
end $$;
revoke all on function private.forget_security_person() from public, anon, authenticated;
create trigger profiles_forget_security after delete on public.profiles for each row execute function private.forget_security_person();

-- What an account is: owner, admin, educator, child or learner.
create or replace function private.account_kind(p public.profiles)
returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from private.super_admin_emails s where s.email = lower(p.email)) then 'owner'
              when p.role = 'admin' or exists (select 1 from public.admins a where a.id = p.app_uid) then 'admin'
              when exists (select 1 from public.parent_requests r where r.child_user_id = p.id and r.status <> 'grown') then 'child'
              when exists (select 1 from public.educators d where d.id = p.app_uid) then 'educator'
              else 'learner' end;
$$;
revoke all on function private.account_kind(public.profiles) from public, anon, authenticated;

-- '' when the person who asks may pause or open this account, otherwise the reason why not.
create or replace function private.why_not_pause(p public.profiles)
returns text language sql stable security definer set search_path = '' as $$
  select case when p.app_uid = private.app_uid() then 'You cannot pause your own account.'
              when private.account_kind(p) = 'owner' then 'The account of the owner cannot be paused.'
              when private.is_super_admin() then ''
              when not private.is_monitor() then 'Only the monitoring team can do this.'
              when private.account_kind(p) = 'admin' then 'Only the super admin can pause an admin.'
              when private.account_kind(p) = 'child' then 'This is the account of a child. Ask the super admin.'
              else '' end;
$$;
revoke all on function private.why_not_pause(public.profiles) from public, anon, authenticated;

create or replace function private.account_card(p public.profiles)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('uid', p.app_uid, 'kind', private.account_kind(p), 'whyNot', private.why_not_pause(p), 'paused', coalesce(p.status, '') = 'suspended', 'joined', p.created_at,
    'name', case when h.hidden then null else nullif(btrim(p.display_name), '') end, 'email', case when h.hidden then null else p.email end,
    'pause', (select jsonb_build_object('reason', case when h.hidden then null else a.reason end, 'by', a.by_name, 'at', a.at, 'byOwner', a.by_owner) from private.account_pauses a where a.person = p.app_uid and a.ended_at is null),
    'earlier', (select count(*) from private.account_pauses a where a.person = p.app_uid and a.ended_at is not null))
  from (select private.account_kind(p) = 'child' and not private.is_super_admin() hidden) h;
$$;
revoke all on function private.account_card(public.profiles) from public, anon, authenticated;

-- Only with the whole email address, so that nobody can read through the list of people.
create or replace function public.monitor_find_account(p_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  perform private.need_monitor();
  select * into p from public.profiles x where lower(x.email) = lower(btrim(coalesce(p_email, ''))) and x.status is distinct from 'deleted' limit 1;
  return case when p.id is null then null else private.account_card(p) end;
end $$;

create or replace function public.monitor_paused()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return coalesce((select jsonb_agg(private.account_card(p) order by p.updated_at desc) from (select * from public.profiles x where x.status = 'suspended' order by x.updated_at desc limit 200) p), '[]'::jsonb);
end $$;

create or replace function public.account_pause(p_uid text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_id bigint;
begin
  perform private.need_monitor();
  select * into p from public.profiles x where x.app_uid = p_uid for update;
  if p.id is null or p.status = 'deleted' then raise exception 'This account is no longer there.' using errcode = 'P0002'; end if;
  if private.why_not_pause(p) <> '' then raise exception '%', private.why_not_pause(p) using errcode = '42501'; end if;
  if p.status = 'suspended' then raise exception 'This account is paused already.' using errcode = '22023'; end if;
  if char_length(v_reason) not between 10 and 1000 then raise exception 'Please write the reason in 10 to 1000 characters.' using errcode = '22023'; end if;
  insert into private.account_pauses (person, reason, by_uid, by_name, by_owner) values (p.app_uid, v_reason, private.app_uid(), private.my_name(), private.is_super_admin()) returning id into v_id;
  perform set_config('sportech.pause', 'on', true);
  update public.profiles x set status = 'suspended', updated_at = now() where x.id = p.id returning * into p;
  update public.admins a set status = 'suspended', updated_at = now() where a.id = p.app_uid;
  perform set_config('sportech.pause', '', true);
  -- Signed out on every device.
  delete from auth.sessions s where s.user_id = p.id;
  insert into public.email_queue (kind, source_id, user_id) values ('account_paused', v_id::text, p.app_uid);
  if not private.is_super_admin() then insert into public.email_queue (kind, source_id, user_id) values ('owner_pause', v_id::text, p.app_uid); end if;
  return private.account_card(p);
end $$;

create or replace function public.account_resume(p_uid text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  a private.account_pauses;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform private.need_monitor();
  select * into p from public.profiles x where x.app_uid = p_uid for update;
  if p.id is null then raise exception 'This account is no longer there.' using errcode = 'P0002'; end if;
  if private.why_not_pause(p) <> '' then raise exception '%', private.why_not_pause(p) using errcode = '42501'; end if;
  if p.status is distinct from 'suspended' then raise exception 'This account is open already.' using errcode = '22023'; end if;
  select * into a from private.account_pauses x where x.person = p.app_uid and x.ended_at is null for update;
  if not private.is_super_admin() and (a.id is null or a.by_owner) then raise exception 'The super admin paused this account. Only the super admin can open it again.' using errcode = '42501'; end if;
  if char_length(v_reason) not between 5 and 1000 then raise exception 'Please write in a few words why the account opens again.' using errcode = '22023'; end if;
  update private.account_pauses x set ended_at = now(), ended_by = private.my_name(), end_reason = v_reason where x.id = a.id;
  perform set_config('sportech.pause', 'on', true);
  update public.profiles x set status = 'active', updated_at = now() where x.id = p.id returning * into p;
  update public.admins x set status = 'active', updated_at = now() where x.id = p.app_uid;
  perform set_config('sportech.pause', '', true);
  insert into public.email_queue (kind, source_id, user_id) values ('account_opened', coalesce(a.id, 0)::text, p.app_uid);
  return private.account_card(p);
end $$;

-- ---------------------------------------------------------------------
-- Reading, in the Monitoring Centre
-- ---------------------------------------------------------------------
create or replace function private.person_name(p_uid text, p_for_owner boolean)
returns text language sql stable security definer set search_path = '' as $$
  select case when p.id is null then null
              when private.account_kind(p) in ('owner', 'admin', 'educator') or p_for_owner then coalesce(nullif(btrim(p.display_name), ''), p.email)
              else 'A learner' end
    from (select 1) one left join public.profiles p on p.app_uid = p_uid;
$$;
revoke all on function private.person_name(text, boolean) from public, anon, authenticated;

create or replace function public.monitor_security()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'country', e.country, 'times', e.times, 'first', e.first_at, 'last', e.last_at,
      'doneAt', e.done_at, 'doneBy', e.done_by, 'note', e.note,
      'person', (select private.account_card(p) from public.profiles p where p.app_uid = e.person)) order by (e.done_at is null) desc, e.last_at desc)
    from (select * from private.security_events x where x.shown order by (x.done_at is null) desc, x.last_at desc limit 300) e), '[]'::jsonb);
end $$;

create or replace function public.monitor_security_done(p_id bigint, p_note text, p_open boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e private.security_events;
  v_note text := btrim(coalesce(p_note, ''));
begin
  perform private.need_monitor();
  select * into e from private.security_events x where x.id = p_id and x.shown for update;
  if e.id is null then raise exception 'This event is no longer there.' using errcode = 'P0002'; end if;
  if not private.is_super_admin() and e.person = private.app_uid() then raise exception 'This event is about your own account. The super admin looks at it.' using errcode = '42501'; end if;
  if not p_open and char_length(v_note) not between 3 and 1000 then raise exception 'Please write what you found, in 3 to 1000 characters.' using errcode = '22023'; end if;
  update private.security_events x set done_at = case when p_open then null else now() end, done_by = case when p_open then null else private.my_name() end, note = nullif(v_note, '') where x.id = e.id;
  return public.monitor_security();
end $$;

create or replace function public.monitor_record(p_area text default null, p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner boolean := private.is_super_admin();
begin
  perform private.need_monitor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.at, 'actor', r.actor_name, 'area', r.area, 'action', r.action, 'source', r.source,
      -- A monitor never sees marks, the name of a learner, or a reason that could hold a name.
      'title', r.title, 'person', case when r.person is null then null else coalesce(private.person_name(r.person, v_owner), 'An account that was deleted') end,
      'before', case when r.area = 'mark' and not v_owner then '{}'::jsonb when v_owner then r.before else r.before - 'refund_reason' - 'revoked_reason' end, 'after', case when r.area = 'mark' and not v_owner then '{}'::jsonb when v_owner then r.after else r.after - 'refund_reason' - 'revoked_reason' end,
      'hidden', r.area = 'mark' and not v_owner) order by r.id desc)
    from (select * from private.admin_record x where (p_area is null or x.area = p_area) and (p_before is null or x.id < p_before) order by x.id desc limit 100) r), '[]'::jsonb);
end $$;

revoke all on function public.monitor_find_account(text), public.monitor_paused(), public.account_pause(text, text), public.account_resume(text, text), public.monitor_security(), public.monitor_security_done(bigint, text, boolean), public.monitor_record(text, bigint) from public, anon;
grant execute on function public.monitor_find_account(text), public.monitor_paused(), public.account_pause(text, text), public.account_resume(text, text), public.monitor_security(), public.monitor_security_done(bigint, text, boolean), public.monitor_record(text, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Small additions to functions that exist. Each one is refused when the function is not as expected.
-- ---------------------------------------------------------------------
alter table public.email_queue drop constraint email_queue_kind_check;
alter table public.email_queue add constraint email_queue_kind_check check (kind in (
  'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched', 'order_delivered', 'order_cancelled', 'course_requested', 'course_opened', 'owner_order', 'owner_course',
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent', 'parent_renew', 'parent_closed', 'parent_grown', 'child_grown', 'owner_question', 'question_received',
  'fitness_paid', 'fitness_given', 'fitness_refunded', 'owner_fitness', 'fitness_waiting', 'fitness_approved', 'fitness_returned', 'question_answer', 'desk_alert',
  'account_paused', 'account_opened', 'owner_pause', 'owner_security'));

do $patch$
declare
  r record;
  f text;
begin
  for r in select * from (values
    ('public.email_queue_take(integer)', $x$  perform private.clean_parent_requests();$x$, $x$  perform private.clean_parent_requests();
  perform private.clean_security();$x$),
    ('public.email_queue_take(integer)', $x$    elsif q.kind = 'desk_alert' then$x$, $x$    elsif q.kind in ('account_paused', 'account_opened', 'owner_pause') then
      -- The reason stays in the Monitoring Centre.
      select jsonb_build_object('by', (select a.by_name from private.account_pauses a where a.id::text = q.source_id))
        into v_details
        from public.profiles p where p.app_uid = q.user_id and (coalesce(p.status, '') = 'suspended') = (q.kind <> 'account_opened');
    elsif q.kind = 'owner_security' then
      select jsonb_build_object('event', e.kind, 'country', coalesce(e.country, ''), 'who', coalesce(private.person_name(e.person, false), ''))
        into v_details
        from private.security_events e where e.id::text = q.source_id and e.done_at is null;
    elsif q.kind = 'desk_alert' then$x$),
    ('public.monitor_today()', $x$    'people', jsonb_build_object($x$, $x$    'security', (select jsonb_build_object('open', count(*), 'high', count(*) filter (where s.kind <> 'wrong_password')) from private.security_events s where s.shown and s.done_at is null),
    'people', jsonb_build_object($x$),
    ('private.guard_profile_update()', $x$  if private.is_trusted_backend() or private.is_super_admin() then$x$, $x$  if private.is_trusted_backend() or private.is_super_admin() or coalesce(current_setting('sportech.pause', true), '') = 'on' then$x$)
  ) v(fn, old_text, new_text) loop
    f := pg_get_functiondef(r.fn::regprocedure);
    if (length(f) - length(replace(f, r.old_text, ''))) <> length(r.old_text) then raise exception '% is not as expected', r.fn; end if;
    execute replace(f, r.old_text, r.new_text);
  end loop;
end $patch$;
