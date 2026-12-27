-- =====================================================================
-- Task 10.6b: queue for the order and course emails.
--
-- The database adds a line to the queue when an order or a paid course request
-- changes. The Cloudflare server takes lines from the queue every few minutes, sends
-- them through Gmail and marks them as sent, or tries again later.
--
-- * The queue holds no names, addresses or phone numbers: only what happened and to
--   which order or enrolment. The details are read when the email is sent.
-- * Customers are emailed only at their confirmed sign-in email, never at an address
--   typed in a form.
-- * Nobody can read or write the queue from the browser.
-- * A problem in the queue never stops an order or an enrolment.

create table public.email_queue (
  id text primary key default private.gen_id() check (private.is_valid_id(id)),
  kind text not null check (kind in (
    'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched',
    'order_delivered', 'order_cancelled', 'course_requested', 'course_opened',
    'owner_order', 'owner_course')),
  source_id text not null,
  -- The person whose action or order this is about.
  user_id text not null,
  status text not null default 'waiting'
    check (status in ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  next_try_at timestamptz not null default now(),
  last_error text check (char_length(last_error) <= 200),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_queue_due_idx on public.email_queue (next_try_at) where status in ('waiting', 'sending');
create index email_queue_source_idx on public.email_queue (source_id, kind, created_at desc);
create index email_queue_user_idx on public.email_queue (user_id, created_at desc);
create index email_queue_sent_idx on public.email_queue (sent_at) where sent_at is not null;

alter table public.email_queue enable row level security;
-- No policies on purpose: only the server and the database's own functions use this table.
revoke all on public.email_queue from public, anon, authenticated;

-- Adds one email. The same news about the same order is not repeated within a day, and one
-- person cannot cause more than 20 emails a day.
create or replace function private.queue_email(p_kind text, p_source_id text, p_user_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_user_id, '') = '' or coalesce(p_source_id, '') = '' then return; end if;
  if exists (select 1 from public.email_queue q
              where q.source_id = p_source_id and q.kind = p_kind and q.created_at > now() - interval '1 day') then
    return;
  end if;
  if (select count(*) from public.email_queue q
       where q.user_id = p_user_id and q.created_at > now() - interval '1 day') >= 20 then
    return;
  end if;
  insert into public.email_queue (kind, source_id, user_id) values (p_kind, p_source_id, p_user_id);
exception when others then
  raise warning 'email not queued (%): %', p_kind, sqlerrm;
end;
$$;
revoke all on function private.queue_email(text, text, text) from public, anon, authenticated;

create or replace function private.queue_order_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.queue_email('order_placed', new.id, new.customer_id);
    perform private.queue_email('owner_order', new.id, new.customer_id);
    return null;
  end if;
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    perform private.queue_email('order_paid', new.id, new.customer_id);
  end if;
  if new.order_status is distinct from old.order_status and new.order_status <> 'pending' then
    perform private.queue_email('order_' || new.order_status, new.id, new.customer_id);
  end if;
  return null;
end;
$$;
revoke all on function private.queue_order_emails() from public, anon, authenticated;

create trigger orders_queue_emails
  after insert or update of order_status, payment_status on public.orders
  for each row execute function private.queue_order_emails();

-- How many payment requests an enrolment holds (extra units are requested this way).
create or replace function private.enrolment_requests(p_orders jsonb)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_orders) = 'array'
    then (select count(*)::int from jsonb_array_elements(p_orders) o where o ->> 'status' = 'requested')
    else 0 end;
$$;
revoke all on function private.enrolment_requests(jsonb) from public, anon, authenticated;

create or replace function private.queue_enrolment_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_status text := case when tg_op = 'UPDATE' then old.status end;
  was_paid numeric := case when tg_op = 'UPDATE' then coalesce(old.paid_amount_ugx, 0) else 0 end;
  had_requests integer := case when tg_op = 'UPDATE' then private.enrolment_requests(old.payment_orders) else 0 end;
begin
  if (new.status = 'pending_payment' and was_status is distinct from 'pending_payment')
     or (new.status = 'active' and was_status = 'active'
         and private.enrolment_requests(new.payment_orders) > had_requests) then
    perform private.queue_email('course_requested', new.id, new.user_id);
    perform private.queue_email('owner_course', new.id, new.user_id);
  elsif new.status = 'active' and coalesce(new.paid_amount_ugx, 0) > 0
        and (was_status is distinct from 'active' or new.paid_amount_ugx > was_paid) then
    perform private.queue_email('course_opened', new.id, new.user_id);
  end if;
  return null;
end;
$$;
revoke all on function private.queue_enrolment_emails() from public, anon, authenticated;

create trigger enrolments_queue_emails
  after insert or update of status, paid_amount_ugx, payment_orders on public.enrolments
  for each row execute function private.queue_enrolment_emails();

-- ---------------------------------------------------------------------
-- Server only: take emails to send, with the details each one needs.
-- ---------------------------------------------------------------------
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
    if q.kind like 'order\_%' or q.kind = 'owner_order' then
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

    if q.kind not like 'owner\_%' then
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

-- Server only: record what happened. p_result: 'sent', 'retry' or 'refused' (never try again).
create or replace function public.email_queue_done(p_id text, p_result text, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_queue e
     set status = case when p_result = 'sent' then 'sent'
                       when p_result = 'refused' or e.attempts >= 5 then 'failed'
                       else 'waiting' end,
         sent_at = case when p_result = 'sent' then now() end,
         last_error = left(p_error, 200),
         -- 5, 10, 20, 40 minutes
         next_try_at = now() + interval '5 minutes' * power(2, greatest(e.attempts, 1) - 1)
   where e.id = p_id and e.status = 'sending';
$$;

revoke all on function public.email_queue_take(integer) from public, anon, authenticated;
revoke all on function public.email_queue_done(text, text, text) from public, anon, authenticated;
grant execute on function public.email_queue_take(integer) to service_role;
grant execute on function public.email_queue_done(text, text, text) to service_role;
grant select on public.email_queue to service_role;
