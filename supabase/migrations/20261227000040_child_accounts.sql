-- =====================================================================
-- Task 10.5c (parent consent, step 3): the parent stays in charge.
--
-- 1. A parent sees their children's accounts, allows or stops chat messages, and can withdraw.
-- 2. Withdrawing closes the account at once: no sign-in, no reading of private data, no writing.
--    After 30 days everything about the child is deleted. Until then the parent can open it again.
-- 3. Permission lasts one year. Reminders go out 30 and 7 days before; without an answer the
--    account closes like after a withdrawal.
-- 4. On the 18th birthday the parent's part ends: the person confirms their age and agrees for
--    themselves, and the request is deleted 7 days later.
--
-- The Worker's timer calls public.parent_rules_run() every 2 minutes.

alter table public.parent_requests drop constraint parent_requests_status_check;
alter table public.parent_requests add constraint parent_requests_status_check
  check (status in ('asked', 'waiting', 'approved', 'refused', 'closed', 'grown'));
alter table public.parent_requests
  -- The child's account, so that a changed email address does not break the link. No foreign key:
  -- if the child deletes the account, the rest of the data must still be found.
  add column child_user_id uuid,
  add column child_app_uid text,
  add column valid_until timestamptz,
  add column reminders integer not null default 0,
  add column closed_at timestamptz,
  add column close_reason text check (close_reason in ('withdrawn', 'expired', 'parent_left', 'child_left', 'office')),
  -- Every consent and change, with date and wording version.
  add column consent_log jsonb not null default '[]'::jsonb;

drop index public.parent_requests_child_email_idx;
create unique index parent_requests_child_email_idx on public.parent_requests (child_email)
  where status in ('waiting', 'approved', 'closed');
create unique index parent_requests_child_user_idx on public.parent_requests (child_user_id)
  where child_user_id is not null;

create or replace function private.consent_entry(p_what text, p_at timestamptz, p_version text, p_chat boolean)
returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_build_array(jsonb_build_object('what', p_what, 'at', p_at, 'version', p_version, 'chat', p_chat)) $$;
revoke all on function private.consent_entry(text, timestamptz, text, boolean) from public, anon, authenticated;

update public.parent_requests r set
    valid_until = r.consented_at + interval '1 year',
    consent_log = private.consent_entry('agreed', r.consented_at, r.consent_version, r.allow_chat)
 where r.status = 'approved';

-- ---------------------------------------------------------------------
-- Who is a child, and whose account is open
-- ---------------------------------------------------------------------
create or replace function private.child_consent(p_user uuid)
returns public.parent_requests
language sql stable security definer set search_path = ''
as $$
  select r.* from public.parent_requests r
    join auth.users u on u.id = r.child_user_id or (r.child_user_id is null and lower(u.email) = r.child_email)
   where u.id = p_user and u.email_confirmed_at is not null
     and r.status = 'approved' and r.parent_user_id is not null and r.valid_until > now()
     and r.child_birth_date > private.uganda_today() - interval '18 years'
   limit 1;
$$;

-- A child's account whose permission ended: it stays a child's account.
create or replace function private.is_closed_child(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.parent_requests r
    where r.child_user_id = p_user
      and (r.status = 'closed'
           or (r.status = 'approved' and r.child_birth_date > private.uganda_today() - interval '18 years'
               and (r.parent_user_id is null or r.valid_until <= now()))));
$$;
revoke all on function private.is_closed_child(uuid) from public, anon, authenticated;

create or replace function private.age_confirmed(p_user uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not private.is_closed_child(p_user) and (
         exists (select 1 from public.age_confirmations a where a.user_id = p_user)
      or exists (select 1 from auth.users u
                  where u.id = p_user and u.raw_user_meta_data -> 'sportech_signup' ->> 'adult' = 'yes')
      or (private.child_consent(p_user)).id is not null);
$$;

-- The access rules already ask this everywhere, so a closed child's account loses its access at once.
create or replace function private.is_not_suspended()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (coalesce(p.status, '') in ('suspended', 'deleted') or p.role = 'revoked')
  ) and not private.is_closed_child(auth.uid());
$$;

create or replace function public.confirm_my_age(p_birth_date date)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := private.uganda_today();
begin
  if auth.uid() is null then
    perform private.deny('Please sign in first.');
  end if;
  if private.is_closed_child(auth.uid()) then
    perform private.deny('This account is closed. A parent or guardian can open it again.');
  end if;
  if (private.child_consent(auth.uid())).id is not null then
    return 'child';
  end if;
  if p_birth_date is null or p_birth_date > v_today or p_birth_date < v_today - interval '120 years' then
    raise exception 'Please check your date of birth.' using errcode = '22023';
  end if;
  if p_birth_date > v_today - interval '18 years' then
    return 'minor';
  end if;
  insert into public.age_confirmations (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  return 'adult';
end;
$$;

-- What the pages need to know about the signed-in person.
create or replace function public.my_account_rules()
returns table (is_child boolean, may_chat boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id is not null, c.id is null or c.allow_chat from (select (private.child_consent(auth.uid())).*) c;
$$;

-- ---------------------------------------------------------------------
-- Closing, opening again and deleting
-- ---------------------------------------------------------------------
create or replace function private.link_child_accounts()
returns void language sql security definer set search_path = ''
as $$
  update public.parent_requests r set
      child_user_id = u.id,
      child_app_uid = coalesce((select p.app_uid from public.profiles p where p.id = u.id), u.id::text)
    from auth.users u
   where r.child_user_id is null and r.status in ('approved', 'closed')
     and lower(u.email) = r.child_email and r.parent_user_id is distinct from u.id;
$$;
revoke all on function private.link_child_accounts() from public, anon, authenticated;

create or replace function private.close_child(p_id text, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  perform private.link_child_accounts();
  update public.parent_requests q set status = 'closed', closed_at = now(), close_reason = p_reason,
         consent_log = q.consent_log || private.consent_entry(p_reason, now(), q.consent_version, q.allow_chat)
   where q.id = p_id and q.status = 'approved' returning * into r;
  if not found then
    perform private.deny('This account is already closed.');
  end if;
  if r.child_user_id is not null then
    -- No new sign-in, and open sessions cannot be renewed.
    update auth.users set banned_until = now() + interval '100 years' where id = r.child_user_id;
    delete from auth.sessions where user_id = r.child_user_id;
  end if;
  perform private.queue_email('parent_closed', r.id, r.id);
end;
$$;
revoke all on function private.close_child(text, text) from public, anon, authenticated;

-- Everything about the child: results, certificates, messages, account and the request itself.
create or replace function private.delete_child(p_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  select * into r from public.parent_requests q where q.id = p_id and q.status = 'closed' for update;
  if not found then return; end if;
  if r.child_app_uid is not null then
    delete from public.certificates where user_id = r.child_app_uid;
    delete from public.transcripts where user_id = r.child_app_uid;
    delete from public.submissions where user_id = r.child_app_uid;
    delete from public.progress where user_id = r.child_app_uid;
    delete from public.course_interactions where student_id = r.child_app_uid;
    delete from public.live_session_messages where user_id = r.child_app_uid;
    delete from public.live_session_participants where user_id = r.child_app_uid;
    delete from public.live_session_rtc_peers where viewer_id = r.child_app_uid;
    delete from public.sportech_talk_messages where user_id = r.child_app_uid;
    delete from public.notifications where user_id = r.child_app_uid;
    delete from public.updates_signups where user_id = r.child_app_uid;
    delete from public.error_reports where user_id = r.child_app_uid;
    delete from public.enrolments where user_id = r.child_app_uid;
    delete from public.email_queue where user_id = r.child_app_uid;
  end if;
  delete from public.updates_signups where lower(email) = r.child_email;
  delete from public.enquiries where lower(email) = r.child_email;
  delete from auth.users where id = r.child_user_id;
  delete from public.email_queue where source_id = r.id;
  delete from public.parent_requests where id = r.id;
end;
$$;
revoke all on function private.delete_child(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- The parent
-- ---------------------------------------------------------------------
create or replace function public.my_children()
returns table (id text, status text, child_name text, child_birth_date date, child_email text, has_account boolean,
               allow_chat boolean, consented_at timestamptz, valid_until timestamptz, renew_now boolean,
               delete_on timestamptz, may_reopen boolean)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.status, r.child_name, r.child_birth_date, r.child_email,
         exists (select 1 from auth.users u where u.id = r.child_user_id or lower(u.email) = r.child_email),
         r.allow_chat, r.consented_at, r.valid_until,
         r.status = 'approved' and r.valid_until < now() + interval '60 days',
         r.closed_at + interval '30 days',
         r.status = 'closed' and r.close_reason <> 'child_left'
           and r.child_birth_date > private.uganda_today() - interval '18 years'
    from public.parent_requests r
   where auth.uid() is not null and r.parent_user_id = auth.uid() and r.status in ('waiting', 'approved', 'closed')
   order by r.child_name;
$$;

create or replace function public.set_child_chat(p_id text, p_allow boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.parent_requests r set allow_chat = p_allow,
         consent_log = r.consent_log || private.consent_entry('chat', now(), r.consent_version, p_allow)
   where r.id = p_id and r.parent_user_id = auth.uid() and r.status = 'approved' and p_allow is not null
     and r.allow_chat <> p_allow;
  if not found then
    perform private.deny('This could not be changed. Please reload the page.');
  end if;
end;
$$;

-- One more year, or opening a closed account again within its 30 days.
create or replace function public.renew_child_consent(p_id text, p_agreed boolean, p_version text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  if private.adult_email(auth.uid()) is null then
    perform private.deny('Please sign in with your own confirmed adult account.');
  end if;
  if p_agreed is not true then
    raise exception 'Please tick that you agree.' using errcode = '22023';
  end if;
  update public.parent_requests q set status = 'approved', valid_until = now() + interval '1 year', reminders = 0,
         closed_at = null, close_reason = null, consent_version = p_version, consented_at = now(),
         consent_log = q.consent_log || private.consent_entry(case when q.status = 'closed' then 'opened again' else 'renewed' end, now(), p_version, q.allow_chat)
   where q.id = p_id and q.parent_user_id = auth.uid()
     and q.child_birth_date > private.uganda_today() - interval '18 years'
     and ((q.status = 'approved' and q.valid_until < now() + interval '60 days')
          or (q.status = 'closed' and q.close_reason <> 'child_left'))
  returning * into r;
  if not found then
    perform private.deny('This permission cannot be renewed now. Please reload the page.');
  end if;
  update auth.users set banned_until = null where id = r.child_user_id;
end;
$$;

-- For the parent and, after a letter or call from the parent, for Education administrators.
create or replace function public.close_child_account(p_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  select * into r from public.parent_requests q where q.id = p_id;
  if r.id is null or auth.uid() is null
     or not (coalesce(r.parent_user_id = auth.uid(), false) or private.is_education_admin()) then
    perform private.deny('Only the parent or an Education administrator can do this.');
  end if;
  if r.status = 'waiting' then
    -- Not approved yet, so there is no account: everything is deleted at once.
    delete from public.parent_requests q where q.id = r.id;
    return;
  end if;
  perform private.close_child(r.id, case when r.parent_user_id = auth.uid() then 'withdrawn' else 'office' end);
end;
$$;

create or replace function public.give_parent_consent(
  p_request_id text, p_parent_name text, p_parent_phone text, p_relationship text,
  p_child_name text, p_child_birth_date date, p_child_email text,
  p_allow_chat boolean, p_agreed boolean, p_version text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me text := private.adult_email(auth.uid());
  v_child text := lower(trim(coalesce(p_child_email, '')));
  v_today date := private.uganda_today();
begin
  if v_me is null then
    perform private.deny('Please sign in with your own confirmed adult account.');
  end if;
  if p_agreed is not true then
    raise exception 'Please tick that you agree.' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_parent_name, ''))) < 3 or char_length(trim(coalesce(p_child_name, ''))) < 2 then
    raise exception 'Please give both full names.' using errcode = '22023';
  end if;
  if coalesce(p_parent_phone, '') !~ '^\+?[0-9][0-9 ]{8,18}$' then
    raise exception 'Please check your phone number.' using errcode = '22023';
  end if;
  if coalesce(p_relationship, '') not in ('parent', 'guardian') then
    raise exception 'Please choose parent or guardian.' using errcode = '22023';
  end if;
  if p_child_birth_date is null or p_child_birth_date > v_today or p_child_birth_date <= v_today - interval '18 years' then
    raise exception 'Please check the date of birth. This page is for children under 18.' using errcode = '22023';
  end if;
  if v_child !~ '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$' or char_length(v_child) > 120 then
    raise exception 'Please check the child''s email address.' using errcode = '22023';
  end if;
  if v_child = v_me
     or exists (select 1 from auth.users u where lower(u.email) = v_child)
     or exists (select 1 from public.parent_requests q where q.child_email = v_child and q.status in ('waiting', 'approved', 'closed')) then
    raise exception 'This email address cannot be used for the child. Please use another one.' using errcode = '22023';
  end if;
  update public.parent_requests r set
      status = 'waiting', parent_user_id = auth.uid(), parent_name = trim(p_parent_name),
      parent_phone = trim(p_parent_phone), relationship = p_relationship, child_name = trim(p_child_name),
      child_birth_date = p_child_birth_date, child_email = v_child, allow_chat = coalesce(p_allow_chat, false),
      consent_version = p_version, consented_at = now()
   where r.id = p_request_id and r.status = 'asked' and r.parent_email = v_me
     and r.created_at > now() - interval '7 days';
  if not found then
    perform private.deny('This request is no longer open. Please ask the child to send it again.');
  end if;
  perform private.queue_email('owner_parent', p_request_id, p_request_id);
end;
$$;

-- ---------------------------------------------------------------------
-- Sportech
-- ---------------------------------------------------------------------
create or replace function public.decide_parent_request(p_request_id text, p_approve boolean, p_phoned boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_education_admin() then
    perform private.deny('Only an Education administrator can decide this.');
  end if;
  if p_approve is true and p_phoned is not true then
    raise exception 'Please phone the parent first, then tick that you spoke to them.' using errcode = '22023';
  end if;
  update public.parent_requests r set
      status = case when p_approve then 'approved' else 'refused' end,
      decided_at = now(), decided_by = private.app_uid(), phoned = coalesce(p_phoned, false),
      -- A refused request keeps nothing about the child.
      child_name = case when p_approve then r.child_name end,
      child_birth_date = case when p_approve then r.child_birth_date end,
      child_email = case when p_approve then r.child_email end,
      parent_phone = case when p_approve then r.parent_phone end,
      valid_until = case when p_approve then r.consented_at + interval '1 year' end,
      consent_log = case when p_approve then private.consent_entry('agreed', r.consented_at, r.consent_version, r.allow_chat) else '[]'::jsonb end
   where r.id = p_request_id and r.status = 'waiting' and r.parent_user_id is distinct from auth.uid();
  if not found then
    perform private.deny('This request was already decided, or it is your own child''s request.');
  end if;
  perform private.queue_email(case when p_approve then 'parent_approved' else 'parent_refused' end, p_request_id, p_request_id);
end;
$$;

drop function public.parent_requests_list();
create function public.parent_requests_list()
returns table (id text, status text, parent_name text, parent_email text, parent_phone text, relationship text,
               child_name text, child_age integer, child_email text, allow_chat boolean, consented_at timestamptz,
               decided_at timestamptz, valid_until timestamptz, delete_on timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_education_admin() then
    perform private.deny('Only an Education administrator can see parent requests.');
  end if;
  return query
    select r.id, r.status, r.parent_name, r.parent_email, r.parent_phone, r.relationship, r.child_name,
           extract(year from age(private.uganda_today(), r.child_birth_date))::int, r.child_email, r.allow_chat, r.consented_at,
           r.decided_at, r.valid_until, r.closed_at + interval '30 days'
      from public.parent_requests r
     where r.status in ('waiting', 'approved', 'closed')
     order by (r.status = 'waiting') desc, r.consented_at desc
     limit 200;
end;
$$;

-- ---------------------------------------------------------------------
-- The timer
-- ---------------------------------------------------------------------
create or replace function public.parent_rules_run()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
  v_grown integer := 0; v_reminded integer := 0; v_closed integer := 0; v_deleted integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('parent_rules_run'));
  perform private.clean_parent_requests();
  perform private.link_child_accounts();

  -- 18 today: the parent's part ends.
  for r in update public.parent_requests q set status = 'grown', closed_at = now()
            where q.status = 'approved' and q.child_birth_date <= private.uganda_today() - interval '18 years'
           returning * loop
    v_grown := v_grown + 1;
    perform private.queue_email('parent_grown', r.id, r.id);
    if r.child_user_id is not null then perform private.queue_email('child_grown', r.id, r.id); end if;
  end loop;
  delete from public.parent_requests q where q.status = 'grown' and q.closed_at < now() - interval '7 days';

  for r in update public.parent_requests q
              set reminders = case when q.valid_until <= now() + interval '7 days' then 2 else 1 end
            where q.status = 'approved' and q.parent_user_id is not null and q.valid_until > now()
              and ((q.reminders = 0 and q.valid_until <= now() + interval '30 days')
                   or (q.reminders = 1 and q.valid_until <= now() + interval '7 days'))
           returning * loop
    v_reminded := v_reminded + 1;
    perform private.queue_email('parent_renew', r.id, r.id);
  end loop;

  for r in select * from public.parent_requests q
            where q.status = 'approved'
              and (q.valid_until <= now() or q.parent_user_id is null
                   or (q.child_user_id is not null and not exists (select 1 from auth.users u where u.id = q.child_user_id))) loop
    v_closed := v_closed + 1;
    perform private.close_child(r.id, case when r.parent_user_id is null then 'parent_left'
                                           when r.valid_until <= now() then 'expired' else 'child_left' end);
  end loop;

  for r in select * from public.parent_requests q where q.status = 'closed' and q.closed_at < now() - interval '30 days' loop
    v_deleted := v_deleted + 1;
    perform private.delete_child(r.id);
  end loop;
  return jsonb_build_object('grown', v_grown, 'reminded', v_reminded, 'closed', v_closed, 'deleted', v_deleted);
end;
$$;

-- ---------------------------------------------------------------------
-- Emails
-- ---------------------------------------------------------------------
alter table public.email_queue drop constraint email_queue_kind_check;
alter table public.email_queue add constraint email_queue_kind_check check (kind in (
  'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched',
  'order_delivered', 'order_cancelled', 'course_requested', 'course_opened',
  'owner_order', 'owner_course',
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent',
  'parent_renew', 'parent_closed', 'parent_grown', 'child_grown'));

create or replace function public.email_queue_take(p_limit integer default 10)
returns table (id text, kind text, to_email text, details jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.email_queue;
  v_email text;
  v_details jsonb;
  v_room integer;
begin
  delete from public.email_queue e where e.created_at < now() - interval '90 days';
  perform private.clean_parent_requests();
  -- Old news is not sent late, e.g. after the email password was missing for some days.
  update public.email_queue e set status = 'skipped', last_error = 'too old'
   where e.status in ('waiting', 'sending') and e.created_at < now() - interval '2 days';
  update public.email_queue e set status = 'failed'
   where e.status = 'sending' and e.attempts >= 5 and e.next_try_at <= now();

  -- Gmail allows about 500 emails a day, shared with the sign-in emails: keep room for those.
  select 300 - count(*) into v_room from public.email_queue e where e.sent_at > now() - interval '1 day';

  for q in
    select * from public.email_queue e
     where e.status in ('waiting', 'sending') and e.next_try_at <= now() and e.attempts < 5
     order by e.created_at, e.id
     limit greatest(0, least(p_limit, 20, v_room))
     for update skip locked
  loop
    v_email := null;
    v_details := null;
    if q.kind like 'parent\_%' or q.kind in ('owner_parent', 'child_grown') then
      select jsonb_build_object('parentName', coalesce(r.parent_name, ''), 'childName', coalesce(r.child_name, ''),
                                'childEmail', coalesce(r.child_email, ''), 'closeReason', coalesce(r.close_reason, ''),
                                'validUntil', r.valid_until, 'deleteOn', r.closed_at + interval '30 days'),
             case when q.kind like 'parent\_%' then r.parent_email
                  when q.kind = 'child_grown' then (select u.email from auth.users u where u.id = r.child_user_id) end
        into v_details, v_email
        from public.parent_requests r where r.id = q.source_id;
    elsif q.kind like 'order\_%' or q.kind = 'owner_order' then
      select jsonb_build_object(
          'orderNumber', o.order_number, 'customerName', o.customer_name, 'customerPhone', o.customer_phone,
          'items', o.items::jsonb, 'subtotal', o.subtotal, 'deliveryFee', o.delivery_fee,
          'totalAmount', o.total_amount, 'fulfillmentType', o.fulfillment_type,
          'deliveryAddress', o.delivery_address, 'district', o.district,
          'pickupLocationName', o.pickup_location_name, 'pickupLocationAddress', o.pickup_location_address,
          'paid', o.payment_status in ('paid', 'refunded'))
        into v_details
        from public.orders o where o.id = q.source_id;
    else
      select jsonb_build_object(
          'courseTitle', c.title,
          'learnerName', coalesce(p.display_name, ''),
          'moreUnits', q.kind <> 'course_opened' and e.status = 'active',
          'amountUgx', case when q.kind = 'course_opened' then e.paid_amount_ugx
                            when e.status = 'pending_payment' then c.price_ugx end)
        into v_details
        from public.enrolments e
        join public.courses c on c.id = e.course_id
        left join public.profiles p on p.app_uid = e.user_id
       where e.id = q.source_id;
    end if;

    if q.kind not like 'owner\_%' and q.kind not like 'parent\_%' and q.kind <> 'child_grown' then
      select u.email into v_email
        from public.profiles p join auth.users u on u.id = p.id
       where p.app_uid = q.user_id and u.email_confirmed_at is not null;
    end if;

    if v_details is null or (q.kind not like 'owner\_%' and v_email is null) then
      update public.email_queue e set status = 'skipped',
             last_error = case when v_details is null then 'order or course not found' else 'no confirmed email' end
       where e.id = q.id;
      continue;
    end if;
    -- If the server stops half-way, the email is tried again after 10 minutes.
    update public.email_queue e
       set status = 'sending', attempts = e.attempts + 1, next_try_at = now() + interval '10 minutes'
     where e.id = q.id;
    id := q.id; kind := q.kind; to_email := v_email; details := v_details;
    return next;
  end loop;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.my_account_rules()',
    'public.my_children()',
    'public.set_child_chat(text, boolean)',
    'public.renew_child_consent(text, boolean, text)',
    'public.close_child_account(text)',
    'public.parent_requests_list()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
revoke all on function public.parent_rules_run() from public, anon, authenticated;
grant execute on function public.parent_rules_run() to service_role;
