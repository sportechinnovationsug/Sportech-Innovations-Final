-- =====================================================================
-- Task 10.5b (parent consent, step 2): children join only with a parent's consent.
--
-- 1. A child gives only a parent's or guardian's email. Nothing about the child is saved.
-- 2. The parent signs in to their own adult account with that confirmed email, gives the
--    child's details and agrees.
-- 3. A Sportech administrator phones the parent and approves or refuses.
-- 4. Only then can the child create an account, with the email and date of birth the parent gave.
--
-- Unanswered requests are deleted after 7 days, undecided ones after 30, refused ones after 7.
-- Limits for children, enforced here: no orders and no online payments; writing in chats only
-- when the parent allowed it. The table is reached only through the functions below.

create table public.parent_requests (
  id text primary key default private.gen_id() check (private.is_valid_id(id)),
  parent_email text not null check (parent_email = lower(parent_email) and char_length(parent_email) <= 120),
  status text not null default 'asked' check (status in ('asked', 'waiting', 'approved', 'refused')),
  asks integer not null default 1,
  last_asked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- Given by the parent, together with the consent
  parent_user_id uuid references auth.users (id) on delete set null,
  parent_name text check (char_length(parent_name) <= 80),
  parent_phone text check (char_length(parent_phone) <= 20),
  relationship text check (relationship in ('parent', 'guardian')),
  child_name text check (char_length(child_name) <= 80),
  child_birth_date date,
  child_email text check (child_email = lower(child_email) and char_length(child_email) <= 120),
  allow_chat boolean not null default false,
  consent_version text check (char_length(consent_version) <= 20),
  consented_at timestamptz,
  -- Sportech's decision
  decided_at timestamptz,
  decided_by text,
  phoned boolean not null default false
);
create unique index parent_requests_child_email_idx on public.parent_requests (child_email)
  where status in ('waiting', 'approved');
create index parent_requests_parent_email_idx on public.parent_requests (parent_email);
create index parent_requests_parent_user_idx on public.parent_requests (parent_user_id);
alter table public.parent_requests enable row level security;
revoke all on public.parent_requests from public, anon, authenticated;
-- No policies on purpose: only the functions below read or write this table.

create or replace function private.clean_parent_requests()
returns void language sql security definer set search_path = ''
as $$
  delete from public.parent_requests r
   where (r.status = 'asked' and r.created_at < now() - interval '7 days')
      or (r.status = 'waiting' and r.consented_at < now() - interval '30 days')
      or (r.status = 'refused' and r.decided_at < now() - interval '7 days');
$$;
revoke all on function private.clean_parent_requests() from public, anon, authenticated;

create or replace function private.uganda_today() returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'Africa/Kampala')::date $$;
revoke all on function private.uganda_today() from public, anon, authenticated;

-- The approved consent behind a child's account, while its parent's account still exists.
create or replace function private.child_consent(p_user uuid)
returns public.parent_requests
language sql stable security definer set search_path = ''
as $$
  select r.* from public.parent_requests r
    join auth.users u on lower(u.email) = r.child_email
   where u.id = p_user and u.email_confirmed_at is not null
     and r.status = 'approved' and r.parent_user_id is not null
     and r.child_birth_date > private.uganda_today() - interval '18 years'
   limit 1;
$$;
revoke all on function private.child_consent(uuid) from public, anon, authenticated;

create or replace function private.age_confirmed(p_user uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.age_confirmations a where a.user_id = p_user)
      or exists (select 1 from auth.users u
                  where u.id = p_user and u.raw_user_meta_data -> 'sportech_signup' ->> 'adult' = 'yes')
      or (private.child_consent(p_user)).id is not null;
$$;

-- An adult with a confirmed email: who may give consent.
create or replace function private.adult_email(p_user uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select lower(u.email) from auth.users u
   where u.id = p_user and u.email_confirmed_at is not null
     and private.age_confirmed(u.id) and (private.child_consent(u.id)).id is null;
$$;
revoke all on function private.adult_email(uuid) from public, anon, authenticated;

-- A child with a consent cannot turn into an adult by typing another date.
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

-- What a child may not do.
create or replace function private.require_confirmed_age()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_child public.parent_requests;
begin
  if auth.uid() is null then return new; end if;
  if not private.age_confirmed(auth.uid()) then
    perform private.deny('Please confirm your age first. Reload the page and answer the question about your date of birth.');
  end if;
  v_child := private.child_consent(auth.uid());
  if v_child.id is not null then
    if tg_table_name = 'orders' then
      perform private.deny('Shop orders are made by a parent or guardian, with their own account.');
    end if;
    if tg_table_name in ('sportech_talk_messages', 'live_session_messages', 'podcast_topic_proposals') and not v_child.allow_chat then
      perform private.deny('Your parent or guardian has not allowed writing messages.');
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.require_payer_age()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  select p.id into v_id from public.profiles p where p.app_uid = new.user_id;
  if v_id is null or not private.age_confirmed(v_id) then
    perform private.deny('Please confirm your age first. Reload the page and answer the question about your date of birth.');
  end if;
  if (private.child_consent(v_id)).id is not null then
    perform private.deny('Payments are made by a parent or guardian.');
  end if;
  return new;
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
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent'));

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
    if q.kind like 'parent\_%' or q.kind = 'owner_parent' then
      select jsonb_build_object('parentName', coalesce(r.parent_name, ''), 'childName', coalesce(r.child_name, ''),
                                'childEmail', coalesce(r.child_email, '')),
             case when q.kind like 'parent\_%' then r.parent_email end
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

    if q.kind not like 'owner\_%' and q.kind not like 'parent\_%' then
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


-- ---------------------------------------------------------------------
-- Step 1: the server asks a parent. The answer never tells whether an address is known.
-- One address gets at most one email a day and three a week; at most 50 new requests a day.
-- ---------------------------------------------------------------------
create or replace function public.parent_request_ask(p_parent_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_parent_email, '')));
  r public.parent_requests;
begin
  if v_email !~ '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$' or char_length(v_email) > 120 then
    raise exception 'Please check the email address.' using errcode = '22023';
  end if;
  perform private.clean_parent_requests();
  perform pg_advisory_xact_lock(hashtext('parent_request_ask'));
  select * into r from public.parent_requests q where q.parent_email = v_email and q.status = 'asked' limit 1;
  if found then
    if r.last_asked_at > now() - interval '1 day' or r.asks >= 3 then return; end if;
    update public.parent_requests q set asks = q.asks + 1, last_asked_at = now() where q.id = r.id;
  else
    if (select count(*) from public.parent_requests q where q.created_at > now() - interval '1 day') >= 50 then
      raise exception 'Too many requests today. Please try again tomorrow.' using errcode = '53400';
    end if;
    insert into public.parent_requests (parent_email) values (v_email) returning * into r;
  end if;
  perform private.queue_email('parent_ask', r.id, r.id);
end;
$$;

-- Step 4: may a child with this email and date of birth create an account?
create or replace function public.parent_child_may_join(p_child_email text, p_birth_date date)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.parent_requests r
    where r.child_email = lower(trim(p_child_email)) and r.child_birth_date = p_birth_date
      and r.status = 'approved' and r.parent_user_id is not null);
$$;
revoke all on function public.parent_request_ask(text) from public, anon, authenticated;
revoke all on function public.parent_child_may_join(text, date) from public, anon, authenticated;
grant execute on function public.parent_request_ask(text) to service_role;
grant execute on function public.parent_child_may_join(text, date) to service_role;

-- ---------------------------------------------------------------------
-- Step 2: the parent
-- ---------------------------------------------------------------------
create or replace function public.my_parent_requests()
returns table (id text, asked_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.created_at from public.parent_requests r
   where auth.uid() is not null and r.status = 'asked'
     and r.created_at > now() - interval '7 days'
     and r.parent_email = private.adult_email(auth.uid())
   order by r.created_at;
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
     or exists (select 1 from public.parent_requests q where q.child_email = v_child and q.status in ('waiting', 'approved')) then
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

-- A parent can also say no: everything is deleted at once.
create or replace function public.decline_parent_request(p_request_id text)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.parent_requests r
   where r.id = p_request_id and r.status = 'asked' and r.parent_email = private.adult_email(auth.uid());
$$;

-- ---------------------------------------------------------------------
-- Step 3: Sportech (super admin and Education admins)
-- ---------------------------------------------------------------------
create or replace function public.parent_requests_list()
returns table (id text, status text, parent_name text, parent_email text, parent_phone text, relationship text,
               child_name text, child_age integer, child_email text, allow_chat boolean, consented_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_education_admin() then
    perform private.deny('Only an Education administrator can see parent requests.');
  end if;
  return query
    select r.id, r.status, r.parent_name, r.parent_email, r.parent_phone, r.relationship, r.child_name,
           extract(year from age(private.uganda_today(), r.child_birth_date))::int, r.child_email, r.allow_chat, r.consented_at, r.decided_at
      from public.parent_requests r
     where r.status in ('waiting', 'approved')
     order by (r.status = 'waiting') desc, r.consented_at desc
     limit 200;
end;
$$;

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
      parent_phone = case when p_approve then r.parent_phone end
   where r.id = p_request_id and r.status = 'waiting' and r.parent_user_id is distinct from auth.uid();
  if not found then
    perform private.deny('This request was already decided, or it is your own child''s request.');
  end if;
  perform private.queue_email(case when p_approve then 'parent_approved' else 'parent_refused' end, p_request_id, p_request_id);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.my_parent_requests()',
    'public.give_parent_consent(text, text, text, text, text, date, text, boolean, boolean, text)',
    'public.decline_parent_request(text)',
    'public.parent_requests_list()',
    'public.decide_parent_request(text, boolean, boolean)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
