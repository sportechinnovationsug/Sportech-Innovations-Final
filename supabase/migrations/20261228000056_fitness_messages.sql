-- =====================================================================
-- Sportech Fitness, piece F16a: emails and messages under the bell.
--
-- * A paid or given programme, and a refund: the person who paid gets an email and a message; a child
--   gets only a message (no emails to children about money).
-- * Checkers hear when a programme waits for them; the person who changed it hears what was decided.
-- * Sportech gets an email about each online payment.
-- Nobody hears about something he or she did. The queue holds only ids; details are read when sending.

alter table public.notifications drop constraint notifications_service_check;
alter table public.notifications add constraint notifications_service_check
  check (service in ('education', 'podcast', 'shop', 'innovations', 'fitness'));

alter table public.email_queue drop constraint email_queue_kind_check;
alter table public.email_queue add constraint email_queue_kind_check check (kind in (
  'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched',
  'order_delivered', 'order_cancelled', 'course_requested', 'course_opened',
  'owner_order', 'owner_course',
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent',
  'parent_renew', 'parent_closed', 'parent_grown', 'child_grown',
  'owner_question', 'question_received',
  'fitness_paid', 'fitness_given', 'fitness_refunded', 'owner_fitness',
  'fitness_waiting', 'fitness_approved', 'fitness_returned'));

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
    elsif q.kind in ('fitness_paid', 'fitness_refunded', 'owner_fitness') then
      -- The id of the payment. childName: the child of the person who paid, never sent to anyone else.
      select jsonb_build_object('programmeId', substr(y.target_id, 38), 'programme', coalesce(p.name, replace(y.description, 'Sportech Fitness programme: ', '')),
                                'amountUgx', y.amount, 'test', y.provider_mode <> 'live', 'refundNeeded', y.paid_after_cancel,
                                'name', coalesce(b.display_name, ''))
             || case when q.kind <> 'owner_fitness' then jsonb_build_object('childName', (
                  select r.child_name from public.parent_requests r
                   where r.parent_user_id = b.id and r.child_user_id::text = left(y.target_id, 36) limit 1)) else '{}'::jsonb end
        into v_details
        from public.payments y
        left join public.profiles b on b.app_uid = y.user_id
        left join public.fitness_programmes p on p.id::text = substr(y.target_id, 38)
       where y.id = q.source_id and (q.kind <> 'fitness_refunded' or y.status = 'refunded');
    elsif q.kind = 'fitness_given' then
      select jsonb_build_object('programmeId', p.id, 'programme', p.name, 'name', coalesce(b.display_name, ''))
        into v_details
        from public.fitness_access a
        join public.fitness_programmes p on p.id = a.programme_id
        left join public.profiles b on b.id = a.user_id
       where a.id::text = q.source_id;
    elsif q.kind in ('fitness_waiting', 'fitness_approved', 'fitness_returned') then
      -- '<programme id>' or '<programme id>_<checker>'. Only when it is still so: old news is not sent.
      select jsonb_build_object('programmeId', p.id, 'programme', p.name, 'checkedBy', coalesce(p.checked_by_name, ''),
                                'note', case when q.kind = 'fitness_returned' then coalesce(p.check_note, '') else '' end)
        into v_details
        from public.fitness_programmes p
       where p.id::text = left(q.source_id, 36) and p.status = substr(q.kind, 9);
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
             last_error = case when v_details is null then 'no longer needed or not found' else 'no confirmed email' end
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
-- Checking
-- ---------------------------------------------------------------------
-- The owner and the chosen checkers who still are Fitness administrators.
create or replace function private.fitness_checker_ids()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select pr.app_uid from public.profiles pr
    join auth.users u on u.id = pr.id
    join private.super_admin_emails s on s.email = lower(u.email)
   where u.email_confirmed_at is not null
  union
  select c.id from public.fitness_checkers c
    join public.admins a on a.id = c.id
   where a.status = 'active' and a.assigned_platforms && array['all', 'sportech-fitness'];
$$;
revoke all on function private.fitness_checker_ids() from public, anon, authenticated;

create or replace function private.tell_fitness_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := coalesce(private.app_uid(), '');
  v_id text;
begin
  if new.status = 'waiting' then
    for v_id in select x from private.fitness_checker_ids() x where x <> v_me loop
      perform private.notify(v_id, 'fitness', 'fitness_waiting', 'A programme waits for you: ' || new.name,
        'Please look at the videos, steps and safety tips, then approve it or send it back.', 'fitness-programmes', new.id::text);
      perform private.queue_email('fitness_waiting', new.id || '_' || v_id, v_id);
    end loop;
  elsif new.status in ('approved', 'returned') and new.changed_by is not null and new.changed_by <> v_me then
    perform private.notify(new.changed_by, 'fitness', 'fitness_' || new.status,
      case new.status when 'approved' then 'Approved: ' else 'Sent back: ' end || new.name,
      case new.status when 'approved' then 'You can show the programme now.' else left(coalesce(new.check_note, ''), 500) end,
      'fitness-programmes', new.id::text);
    perform private.queue_email('fitness_' || new.status, new.id::text, new.changed_by);
  end if;
  return null;
exception when others then
  -- A problem with a message never stops the checking.
  raise warning 'fitness check messages: %', sqlerrm;
  return null;
end;
$$;
revoke all on function private.tell_fitness_check() from public, anon, authenticated;
create trigger fitness_programmes_tell after update of status on public.fitness_programmes
  for each row when (old.status is distinct from new.status) execute function private.tell_fitness_check();

-- ---------------------------------------------------------------------
-- Paid, given and refunded
-- ---------------------------------------------------------------------
create or replace function private.tell_fitness_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text; v_person text; v_payer text; v_link text := 'fitness-programme:' || new.programme_id;
begin
  select p.name into v_name from public.fitness_programmes p where p.id = new.programme_id;
  select pr.app_uid into v_person from public.profiles pr where pr.id = new.user_id;
  if new.payment_id is not null then
    select y.user_id into v_payer from public.payments y where y.id = new.payment_id;
    perform private.queue_email('fitness_paid', new.payment_id, v_payer);
    if v_payer is distinct from v_person then
      perform private.notify(v_payer, 'fitness', 'fitness_paid', 'Paid: ' || v_name, 'The whole programme is open for your child now.', v_link, new.payment_id);
    end if;
  elsif (private.child_consent(new.user_id)).id is null then
    perform private.queue_email('fitness_given', new.id::text, v_person);
  end if;
  perform private.notify(v_person, 'fitness', 'fitness_open', 'Open for you: ' || v_name, 'You can train with the whole programme now.', v_link, new.id::text);
  return null;
exception when others then
  raise warning 'fitness access messages: %', sqlerrm;
  return null;
end;
$$;
revoke all on function private.tell_fitness_access() from public, anon, authenticated;
create trigger fitness_access_tell after insert on public.fitness_access
  for each row when (new.source <> 'before') execute function private.tell_fitness_access();

create or replace function private.tell_fitness_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount text := new.currency || ' ' || to_char(new.amount, 'FM999,999,999,990');
  v_name text := replace(new.description, 'Sportech Fitness programme: ', '');
  v_id text;
begin
  if new.status = 'paid' then
    perform private.queue_email('owner_fitness', new.id, new.user_id);
    if (select y.paid_after_cancel from public.payments y where y.id = new.id) then
      perform private.notify(new.user_id, 'fitness', 'fitness_paid_twice', 'We will refund your payment: ' || v_name,
        'Your payment of ' || v_amount || ' arrived, but the programme was already open or is no longer there. Sportech Fitness will refund it to you.', null, new.id);
      for v_id in select a.id from public.admins a where a.status = 'active' and a.assigned_platforms && array['all', 'sportech-fitness'] loop
        perform private.notify(v_id, 'fitness', 'fitness_refund_needed', 'Refund needed: ' || v_name,
          'A payment of ' || v_amount || ' opened nothing new. Open Payments and press "Request refund".', 'fitness-payments', new.id);
      end loop;
    end if;
  else
    perform private.queue_email('fitness_refunded', new.id, new.user_id);
    perform private.notify(new.user_id, 'fitness', 'payment_refunded', 'Refund processed: ' || v_name,
      'Your payment of ' || v_amount || ' has been refunded.', null, new.id);
    select pr.app_uid into v_id from public.profiles pr where pr.id::text = left(new.target_id, 36);
    if v_id is distinct from new.user_id and not coalesce(new.paid_after_cancel, false) then
      perform private.notify(v_id, 'fitness', 'fitness_closed', 'Closed: ' || v_name,
        'This programme is no longer open for you. Please ask your parent or guardian.', null, new.id);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'fitness payment messages: %', sqlerrm;
  return null;
end;
$$;
revoke all on function private.tell_fitness_payment() from public, anon, authenticated;
-- The name sorts after payments_open_fitness, so it is known by now whether the programme was opened.
create trigger payments_tell_fitness after update of status on public.payments
  for each row when (new.purpose = 'fitness_programme' and old.status is distinct from new.status
    and (new.status = 'refunded' or (new.status = 'paid' and old.status <> 'refund_requested')))
  execute function private.tell_fitness_payment();
