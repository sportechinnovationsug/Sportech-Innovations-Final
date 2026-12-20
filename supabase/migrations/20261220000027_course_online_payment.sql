-- Task 8.3: learners can pay for a paid course online with Pesapal.
--
-- * payment_start('course_enrolment', <course id>) takes the price from the course
--   in the database (UGX, full course). The payment's target is the learner's own
--   enrolment id (<user id>_<course id>), so every learner pays for their own place.
-- * When the server records a confirmed Pesapal payment (status becomes 'paid'),
--   the learner's enrolment is unlocked automatically for the whole course, exactly
--   as an Education admin's "Mark as paid" does. Any waiting manual request is
--   replaced, so the admin is not asked to confirm it again.
-- * Refunds do not lock the course again automatically yet (task 8.5).

create or replace function public.payment_start(
  p_user_id text, p_purpose text, p_target_id text, p_mode text)
returns table (
  payment_id text, amount numeric, currency text, description text,
  email text, display_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount numeric;
  v_currency text;
  v_description text;
  v_service text;
  v_target text;
  v_enrolment_status text;
begin
  if coalesce(p_user_id, '') = '' then
    perform private.deny('Sign in to pay.');
  end if;
  if p_mode not in ('sandbox', 'live') then
    perform private.deny('Unknown payment mode.');
  end if;

  if p_purpose = 'shop_order' then
    select o.total_amount, upper(coalesce(o.currency, 'UGX')), 'Sportech Shop order ' || o.order_number
      into v_amount, v_currency, v_description
      from public.orders o
     where o.id = p_target_id
       and o.customer_id = p_user_id
       and o.payment_status = 'unpaid'
       and o.order_status <> 'cancelled'
     for update;
    if not found then
      perform private.deny('This order cannot be paid online.');
    end if;
    v_service := 'shop';
    v_target := p_target_id;
  elsif p_purpose = 'course_enrolment' then
    select round(c.price_ugx), 'UGX', 'Sportech Education course: ' || coalesce(c.title, 'course')
      into v_amount, v_currency, v_description
      from public.courses c
     where c.id = p_target_id
       and c.publication_status = 'published';
    if not found then
      perform private.deny('This course is not available.');
    end if;
    if private.course_is_free(p_target_id) or coalesce(v_amount, 0) <= 0 then
      perform private.deny('This course is free: enrol directly.');
    end if;
    v_target := p_user_id || '_' || p_target_id;
    select e.status into v_enrolment_status
      from public.enrolments e where e.id = v_target for update;
    if v_enrolment_status = 'active' then
      perform private.deny('This course is already open for you.');
    end if;
    v_service := 'education';
  else
    perform private.deny('Unknown payment purpose.');
  end if;

  if exists (select 1 from public.payments p
              where p.purpose = p_purpose and p.target_id = v_target and p.status = 'paid') then
    perform private.deny('This has already been paid.');
  end if;

  update public.payments p set status = 'cancelled', updated_at = now()
   where p.purpose = p_purpose and p.target_id = v_target and p.status = 'pending';
  insert into public.payments (user_id, purpose, target_id, service, amount, currency, description, provider_mode)
  values (p_user_id, p_purpose, v_target, v_service, v_amount, v_currency, left(v_description, 100), p_mode)
  returning id into payment_id;

  amount := v_amount;
  currency := v_currency;
  description := left(v_description, 100);
  select pr.email, pr.display_name into email, display_name
    from public.profiles pr where pr.app_uid = p_user_id limit 1;
  return next;
end;
$$;
revoke all on function public.payment_start(text, text, text, text) from public, anon, authenticated;
grant execute on function public.payment_start(text, text, text, text) to service_role;

create or replace function private.unlock_course_after_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course_id text;
  v_title text;
  v_service text;
  v_lessons jsonb;
  v_order jsonb;
begin
  if left(new.target_id, length(new.user_id) + 1) <> new.user_id || '_' then
    return new;
  end if;
  v_course_id := substr(new.target_id, length(new.user_id) + 2);
  select c.title, c.service_id into v_title, v_service from public.courses c where c.id = v_course_id;
  if not found then
    return new;
  end if;
  select coalesce(jsonb_agg(l.id order by l.id), '[]'::jsonb) into v_lessons
    from public.lessons l where l.course_id = v_course_id;

  v_order := jsonb_build_object(
    'id', 'pay_' || new.id,
    'scope', 'full',
    'unitIds', v_lessons,
    'amountUgx', new.amount,
    'amountUsd', 0,
    'percentagePaid', 100,
    'paymentMethod', 'Pesapal' || coalesce(' · ' || new.payment_method, ''),
    'reference', new.id,
    'status', 'paid',
    'paidAt', to_char(coalesce(new.paid_at, now()) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );

  insert into public.enrolments as e (
    id, user_id, course_id, course_title, service_id, status, access_scope, paid_unit_ids,
    paid_amount_ugx, paid_amount_usd, paid_percentage, payment_orders, enrolled_at, updated_at)
  values (
    new.target_id, new.user_id, v_course_id, coalesce(v_title, 'Sportech Course'), v_service,
    'active', 'full', v_lessons, new.amount, 0, 100, jsonb_build_array(v_order), now(), now())
  on conflict (id) do update set
    status = 'active',
    access_scope = 'full',
    paid_unit_ids = excluded.paid_unit_ids,
    paid_amount_ugx = excluded.paid_amount_ugx,
    paid_amount_usd = 0,
    paid_percentage = 100,
    payment_orders = coalesce(
      (select jsonb_agg(o) from jsonb_array_elements(
         case when jsonb_typeof(e.payment_orders) = 'array' then e.payment_orders else '[]'::jsonb end) o
       where coalesce(o->>'status', '') <> 'requested'),
      '[]'::jsonb) || jsonb_build_array(v_order),
    enrolled_at = coalesce(e.enrolled_at, now()),
    cancelled_at = null,
    updated_at = now();
  return new;
end;
$$;
revoke all on function private.unlock_course_after_payment() from public, anon, authenticated;

drop trigger if exists payments_unlock_course on public.payments;
create trigger payments_unlock_course
  after update of status on public.payments
  for each row
  when (new.purpose = 'course_enrolment' and new.status = 'paid' and old.status is distinct from 'paid')
  execute function private.unlock_course_after_payment();
