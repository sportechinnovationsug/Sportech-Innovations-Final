-- =====================================================================
-- Task 10.7b: emails about questions sent through the website (table enquiries: the Help Centre,
-- the contact forms and "Join our team").
--
-- 1. Sportech gets an email about each new question.
-- 2. The person gets "We received your message".
--
-- Anyone can fill in the form, with any email address. So that nobody can misuse it:
-- * the confirmation is a fixed text: it repeats nothing that was typed in the form;
-- * one address gets at most one confirmation a day, and at most 40 are sent a day in all;
-- * Sportech gets at most 30 of these emails a day; the last one says that there can be more;
-- * one address can send at most 5 messages a day, and at most 200 are accepted a day in all.

alter table public.email_queue drop constraint email_queue_kind_check;
alter table public.email_queue add constraint email_queue_kind_check check (kind in (
  'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched',
  'order_delivered', 'order_cancelled', 'course_requested', 'course_opened',
  'owner_order', 'owner_course',
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent',
  'parent_renew', 'parent_closed', 'parent_grown', 'child_grown',
  'owner_question', 'question_received'));

-- name+anything@example.com is the same mailbox as name@example.com.
create or replace function private.mailbox(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(trim(coalesce(p_email, ''))), '\+[^@]*@', '@');
$$;
revoke all on function private.mailbox(text) from public, anon, authenticated;

create index enquiries_created_idx on public.enquiries (created_at desc);

create or replace function private.limit_enquiries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then return new; end if;
  -- One at a time, so that many messages sent together are counted too.
  perform pg_advisory_xact_lock(hashtext('sportech_enquiries'));
  -- The browser cannot choose the date, or a message could hide from the limits.
  new.created_at := now();
  if (select count(*) from public.enquiries e
       where private.mailbox(e.email) = private.mailbox(new.email) and e.created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.enquiries e where e.created_at > now() - interval '1 day') >= 200 then
    raise exception 'We received many messages today. Please try again tomorrow, or write to us by email.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_enquiries() from public, anon, authenticated;

create trigger enquiries_a_limit
  before insert on public.enquiries
  for each row execute function private.limit_enquiries();

create or replace function private.queue_question_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.email_queue q
       where q.kind = 'owner_question' and q.created_at > now() - interval '1 day') < 30 then
    perform private.queue_email('owner_question', new.id, new.id);
  end if;
  if new.email ~* '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$'
     and (select count(*) from public.email_queue q
           where q.kind = 'question_received' and q.created_at > now() - interval '1 day') < 40
     and not exists (
       select 1 from public.email_queue q join public.enquiries e on e.id = q.source_id
        where q.kind = 'question_received' and q.created_at > now() - interval '1 day'
          and private.mailbox(e.email) = private.mailbox(new.email)) then
    perform private.queue_email('question_received', new.id, new.id);
  end if;
  return null;
exception when others then
  -- A problem with the emails never stops a question.
  raise warning 'question emails not queued: %', sqlerrm;
  return null;
end;
$$;
revoke all on function private.queue_question_emails() from public, anon, authenticated;

create trigger enquiries_queue_emails
  after insert on public.enquiries
  for each row execute function private.queue_question_emails();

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
    elsif q.kind in ('owner_question', 'question_received') then
      -- The confirmation holds nothing that the visitor wrote. A safety concern is read only in the
      -- admin pages, so the email to Sportech says only that one is waiting.
      select case
               when q.kind = 'question_received' then '{}'::jsonb
               when e.subject ilike 'Help: Safety and privacy%' then jsonb_build_object('safety', true)
               else jsonb_build_object('name', e.name, 'email', e.email, 'phone', coalesce(e.phone, ''),
                                       'subject', coalesce(e.subject, ''), 'message', e.message)
             end || case when q.kind = 'owner_question' and (
                      select count(*) from public.email_queue b
                       where b.kind = 'owner_question' and b.created_at > q.created_at - interval '1 day'
                         and b.created_at <= q.created_at) >= 30
                    then jsonb_build_object('lastToday', true) else '{}'::jsonb end,
             case when q.kind = 'question_received' then e.email end
        into v_details, v_email
        from public.enquiries e where e.id = q.source_id;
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

    if q.kind not like 'owner\_%' and q.kind not like 'parent\_%' and q.kind not in ('child_grown', 'question_received') then
      select u.email into v_email
        from public.profiles p join auth.users u on u.id = p.id
       where p.app_uid = q.user_id and u.email_confirmed_at is not null;
    end if;

    if v_details is null or (q.kind not like 'owner\_%' and v_email is null) then
      update public.email_queue e set status = 'skipped',
             last_error = case when v_details is null then 'order, course or question not found' else 'no confirmed email' end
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
