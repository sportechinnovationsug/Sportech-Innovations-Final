-- Task 8.5: refunds for online (Pesapal) payments, and an admin list of payments.
--
-- Flow: an admin of the payment's service asks for a refund with a reason
-- (request_payment_refund). The server then sends the request to Pesapal
-- (payment_refund_sent / payment_refund_failed). Pesapal finalises a refund only
-- after the merchant approves it in the Pesapal dashboard; when Pesapal then
-- reports the payment as reversed, payment_record_result marks it 'refunded'
-- and the trigger below locks the course again or marks the Shop order refunded,
-- and tells the customer.

alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('pending', 'paid', 'failed', 'cancelled', 'refund_requested', 'refunded'));
alter table public.payments
  add column if not exists refund_reason text check (char_length(refund_reason) <= 300),
  add column if not exists refund_requested_by text check (char_length(refund_requested_by) <= 128),
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refund_sent_at timestamptz,
  add column if not exists refund_error text check (char_length(refund_error) <= 200),
  add column if not exists refunded_at timestamptz;

-- Still only one successful payment per order or course place, also while a refund is pending.
drop index if exists public.payments_one_paid_per_target;
create unique index payments_one_paid_per_target
  on public.payments (purpose, target_id) where status in ('paid', 'refund_requested');

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'refunded'));

-- Who may handle a payment: the super admin, or an admin of its service.
create or replace function private.can_admin_payment(p_service text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
      or (p_service = 'shop' and private.is_shop_admin())
      or (p_service = 'education' and private.is_education_admin());
$$;
revoke all on function private.can_admin_payment(text) from public, anon;
grant execute on function private.can_admin_payment(text) to authenticated;

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select
  using (
    user_id = (select private.app_uid())
    or (select private.can_admin_payment(service))
  );

-- Admin list of payments, with the customer's name and email.
create or replace function public.admin_payments_list()
returns table (
  id text, created_at timestamptz, service text, purpose text, target_id text,
  description text, amount numeric, currency text, status text, provider_mode text,
  payment_method text, confirmation_code text, provider_tracking_id text,
  paid_at timestamptz, refund_reason text, refund_requested_at timestamptz,
  refund_sent_at timestamptz, refund_error text, refunded_at timestamptz,
  customer_name text, customer_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.created_at, p.service, p.purpose, p.target_id, p.description, p.amount, p.currency,
         p.status, p.provider_mode, p.payment_method, p.confirmation_code, p.provider_tracking_id,
         p.paid_at, p.refund_reason, p.refund_requested_at, p.refund_sent_at, p.refund_error, p.refunded_at,
         pr.display_name, pr.email
    from public.payments p
    left join public.profiles pr on pr.app_uid = p.user_id
   where private.can_admin_payment(p.service)
   order by p.created_at desc
   limit 1000;
$$;
revoke all on function public.admin_payments_list() from public, anon;
grant execute on function public.admin_payments_list() to authenticated;

-- An admin asks for a refund. Only a paid payment of their own service, once.
create or replace function public.request_payment_refund(p_payment_id text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.payments;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into v from public.payments where id = p_payment_id for update;
  if not found or not private.can_admin_payment(v.service) then
    perform private.deny('Payment not found.');
  end if;
  if v.status = 'refund_requested' then
    perform private.deny('A refund has already been requested for this payment.');
  end if;
  if v.status <> 'paid' then
    perform private.deny('Only a paid payment can be refunded.');
  end if;
  if coalesce(v.confirmation_code, '') = '' then
    perform private.deny('This payment has no Pesapal confirmation code, so it cannot be refunded online.');
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 300 then
    perform private.deny('Please give a reason for the refund (5 to 300 characters).');
  end if;
  update public.payments
     set status = 'refund_requested', refund_reason = v_reason,
         refund_requested_by = private.app_uid(), refund_requested_at = now(),
         refund_sent_at = null, refund_error = null, updated_at = now()
   where id = v.id;
end;
$$;
revoke all on function public.request_payment_refund(text, text) from public, anon;
grant execute on function public.request_payment_refund(text, text) to authenticated;

-- Server only: the refund request reached Pesapal / was refused by Pesapal.
create or replace function public.payment_refund_sent(p_payment_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payments set refund_sent_at = now(), refund_error = null, updated_at = now()
   where id = p_payment_id and status = 'refund_requested';
$$;

create or replace function public.payment_refund_failed(p_payment_id text, p_message text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payments
     set status = 'paid', refund_error = left(coalesce(p_message, 'Pesapal refused the refund request.'), 200),
         refund_sent_at = null, updated_at = now()
   where id = p_payment_id and status = 'refund_requested';
$$;
revoke all on function public.payment_refund_sent(text) from public, anon, authenticated;
revoke all on function public.payment_refund_failed(text, text) from public, anon, authenticated;
grant execute on function public.payment_refund_sent(text) to service_role;
grant execute on function public.payment_refund_failed(text, text) to service_role;

-- Recording Pesapal's answer now also understands refunds.
create or replace function public.payment_record_result(
  p_payment_id text, p_tracking_id text, p_result text, p_amount numeric, p_currency text,
  p_provider_status text, p_payment_method text, p_confirmation_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.payments;
begin
  select * into v from public.payments where id = p_payment_id for update;
  if not found then
    perform private.deny('Payment not found.');
  end if;
  if v.provider_tracking_id is not null and p_tracking_id is not null
     and v.provider_tracking_id <> p_tracking_id then
    perform private.deny('Payment reference does not match.');
  end if;

  update public.payments
     set last_checked_at = now(),
         provider_status = left(p_provider_status, 60),
         payment_method = coalesce(left(p_payment_method, 60), payment_method),
         provider_tracking_id = coalesce(provider_tracking_id, p_tracking_id),
         confirmation_code = coalesce(confirmation_code, left(p_confirmation_code, 128)),
         updated_at = now()
   where id = v.id;

  if p_result = 'paid' then
    if v.status in ('paid', 'refund_requested', 'refunded') then
      return v.status;
    end if;
    if v.status not in ('pending', 'failed', 'cancelled') then
      return v.status;
    end if;
    if exists (select 1 from public.payments o
                where o.purpose = v.purpose and o.target_id = v.target_id
                  and o.status in ('paid', 'refund_requested') and o.id <> v.id) then
      update public.payments set provider_status = 'DUPLICATE_PAID', updated_at = now() where id = v.id;
      return 'duplicate';
    end if;
    if p_amount is null or round(p_amount, 2) <> v.amount or upper(coalesce(p_currency, '')) <> v.currency then
      update public.payments set provider_status = 'AMOUNT_MISMATCH', updated_at = now() where id = v.id;
      return 'mismatch';
    end if;
    update public.payments
       set status = 'paid', paid_at = now(),
           confirmation_code = left(p_confirmation_code, 128), updated_at = now()
     where id = v.id;
    return 'paid';
  elsif p_result = 'failed' then
    if v.status = 'pending' then
      update public.payments set status = 'failed', updated_at = now() where id = v.id;
      return 'failed';
    end if;
    return v.status;
  elsif p_result = 'reversed' then
    if v.status in ('paid', 'refund_requested') then
      update public.payments set status = 'refunded', refunded_at = now(), updated_at = now() where id = v.id;
      return 'refunded';
    end if;
    return v.status;
  elsif p_result = 'pending' then
    return v.status;
  end if;
  perform private.deny('Unknown payment result.');
end;
$$;
revoke all on function public.payment_record_result(text, text, text, numeric, text, text, text, text) from public, anon, authenticated;
grant execute on function public.payment_record_result(text, text, text, numeric, text, text, text, text) to service_role;

-- Shop orders: only the server can mark an order refunded.
create or replace function private.guard_order_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  trusted boolean := private.is_trusted_backend();
begin
  if tg_op = 'INSERT' then
    new.payment_method := 'pay_on_handover';
    new.payment_status := 'unpaid';
    new.paid_at := null;
    new.paid_by := null;
    return new;
  end if;
  if new.payment_status is distinct from old.payment_status then
    if (new.payment_status = 'refunded' or old.payment_status = 'refunded') and not trusted then
      perform private.deny('Refunds are recorded automatically once Pesapal confirms them.');
    end if;
    if new.payment_status = 'paid' then
      if new.order_status = 'cancelled' then
        perform private.deny('A cancelled order cannot be marked as paid.');
      end if;
      new.paid_at := now();
      new.paid_by := coalesce(private.app_uid(), case when trusted then 'pesapal' end);
    elsif new.payment_status = 'refunded' then
      new.paid_at := old.paid_at;
      new.paid_by := old.paid_by;
    else
      if old.payment_method = 'pesapal' and not trusted then
        perform private.deny('An online payment can only be reversed with a refund.');
      end if;
      new.paid_at := null;
      new.paid_by := null;
    end if;
  else
    new.paid_at := old.paid_at;
    new.paid_by := old.paid_by;
  end if;
  if not trusted then
    new.payment_method := old.payment_method;
  end if;
  return new;
end;
$$;

-- When a payment is refunded: lock the course again / mark the order refunded, and tell the customer.
create or replace function private.apply_payment_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_number text;
begin
  if new.purpose = 'course_enrolment' then
    update public.enrolments e
       set status = 'cancelled',
           cancelled_at = now(),
           access_scope = null,
           paid_unit_ids = '[]'::jsonb,
           paid_amount_ugx = 0,
           paid_amount_usd = 0,
           paid_percentage = 0,
           payment_orders = coalesce(
             (select jsonb_agg(case when o->>'reference' = new.id
                                    then o || jsonb_build_object('status', 'refunded') else o end)
                from jsonb_array_elements(
                  case when jsonb_typeof(e.payment_orders) = 'array' then e.payment_orders else '[]'::jsonb end) o),
             '[]'::jsonb),
           updated_at = now()
     where e.id = new.target_id and e.user_id = new.user_id
     returning e.course_title into v_title;
    perform private.notify(new.user_id, 'education', 'payment_refunded',
      'Refund processed: ' || coalesce(v_title, 'your course'),
      'Your payment of ' || new.currency || ' ' || to_char(new.amount, 'FM999,999,999,990') ||
      ' has been refunded, so the course is closed. You can enrol again at any time.',
      'learner-dashboard', new.id);
  elsif new.purpose = 'shop_order' then
    update public.orders o
       set payment_status = 'refunded'
     where o.id = new.target_id and o.customer_id = new.user_id and o.payment_status = 'paid'
     returning o.order_number into v_number;
    perform private.notify(new.user_id, 'shop', 'payment_refunded',
      'Refund processed' || coalesce(' for order ' || v_number, ''),
      'Your payment of ' || new.currency || ' ' || to_char(new.amount, 'FM999,999,999,990') || ' has been refunded.',
      'shop-orders', new.id);
  end if;
  return new;
end;
$$;
revoke all on function private.apply_payment_refund() from public, anon, authenticated;

drop trigger if exists payments_apply_refund on public.payments;
create trigger payments_apply_refund
  after update of status on public.payments
  for each row
  when (new.status = 'refunded' and old.status is distinct from 'refunded')
  execute function private.apply_payment_refund();
