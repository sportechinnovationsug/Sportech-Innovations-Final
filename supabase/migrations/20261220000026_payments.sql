-- Task 8.2: payments foundation (Pesapal, sandbox first).
--
-- One row per online payment attempt. Only Sportech's server (the Cloudflare Worker,
-- using the Supabase secret key) creates or changes rows, through the functions below.
-- The browser can never mark anything as paid: a payment becomes "paid" only after the
-- server has asked Pesapal for the transaction status and the amount and currency match.
-- People see their own payments; Education and Shop admins see their service's.
--
-- What a paid payment unlocks (a course, a Shop order) is added per service in
-- tasks 8.3 and 8.4.

create table if not exists public.payments (
  -- Also Sportech's merchant reference sent to Pesapal.
  id text primary key default private.gen_id() check (private.is_valid_id(id)),
  user_id text not null check (char_length(user_id) between 1 and 128),
  purpose text not null check (purpose in ('course_enrolment', 'shop_order')),
  target_id text not null check (char_length(target_id) between 1 and 128),
  service text not null check (service in ('education', 'shop')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null check (currency in ('UGX', 'USD')),
  description text not null check (char_length(description) between 1 and 100),
  provider text not null default 'pesapal' check (provider in ('pesapal')),
  provider_mode text not null check (provider_mode in ('sandbox', 'live')),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  provider_tracking_id text unique check (char_length(provider_tracking_id) <= 128),
  provider_status text check (char_length(provider_status) <= 60),
  payment_method text check (char_length(payment_method) <= 60),
  confirmation_code text check (char_length(confirmation_code) <= 128),
  paid_at timestamptz,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_user_idx on public.payments (user_id, created_at desc);
create index if not exists payments_target_idx on public.payments (purpose, target_id);
-- Never two successful payments for the same thing.
create unique index if not exists payments_one_paid_per_target
  on public.payments (purpose, target_id) where status = 'paid';

alter table public.payments enable row level security;

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select
  using (
    user_id = (select private.app_uid())
    or (service = 'education' and (select private.is_education_admin()))
    or (service = 'shop' and (select private.is_shop_admin()))
  );
-- No insert, update or delete policies: only the server functions below write.

revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

-- ---------------------------------------------------------------------
-- Server-only functions (service_role). The browser cannot call them.
-- ---------------------------------------------------------------------

-- Starts a payment for something the person owns. The amount always
-- comes from the database, never from the browser.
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
  elsif p_purpose = 'course_enrolment' then
    -- Added in task 8.3.
    perform private.deny('Online payment for courses is not available yet.');
  else
    perform private.deny('Unknown payment purpose.');
  end if;

  if exists (select 1 from public.payments p
              where p.purpose = p_purpose and p.target_id = p_target_id and p.status = 'paid') then
    perform private.deny('This has already been paid.');
  end if;

  -- Any earlier payment still waiting for this item is closed; a new one starts.
  -- (If money still arrives on a closed one, payment_record_result accepts it.)
  update public.payments p set status = 'cancelled', updated_at = now()
   where p.purpose = p_purpose and p.target_id = p_target_id and p.status = 'pending';
  insert into public.payments (user_id, purpose, target_id, service, amount, currency, description, provider_mode)
  values (p_user_id, p_purpose, p_target_id, v_service, v_amount, v_currency, left(v_description, 100), p_mode)
  returning id into payment_id;

  amount := v_amount;
  currency := v_currency;
  description := left(v_description, 100);
  select pr.email, pr.display_name into email, display_name
    from public.profiles pr where pr.app_uid = p_user_id limit 1;
  return next;
end;
$$;

-- Stores Pesapal's tracking id for a payment once the order is submitted.
create or replace function public.payment_set_tracking(p_payment_id text, p_tracking_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.payments
     set provider_tracking_id = p_tracking_id, updated_at = now()
   where id = p_payment_id and status = 'pending'
     and (provider_tracking_id is null or provider_tracking_id = p_tracking_id);
  if not found then
    perform private.deny('Payment not found or no longer waiting.');
  end if;
end;
$$;

-- Records what Pesapal reported for a payment. Safe to call many times.
--   p_result: 'paid' | 'failed' | 'reversed' | 'pending'
-- A payment becomes paid only if the amount and currency Pesapal reports match.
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
         updated_at = now()
   where id = v.id;

  if p_result = 'paid' then
    if v.status = 'paid' then
      return 'paid';
    end if;
    if v.status not in ('pending', 'failed', 'cancelled') then
      return v.status;
    end if;
    if exists (select 1 from public.payments o
                where o.purpose = v.purpose and o.target_id = v.target_id and o.status = 'paid' and o.id <> v.id) then
      -- Money arrived twice for the same thing: keep it visible for a refund.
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
    if v.status = 'paid' then
      update public.payments set status = 'refunded', updated_at = now() where id = v.id;
      return 'refunded';
    end if;
    return v.status;
  elsif p_result = 'pending' then
    return v.status;
  end if;
  perform private.deny('Unknown payment result.');
end;
$$;

revoke all on function public.payment_start(text, text, text, text) from public, anon, authenticated;
revoke all on function public.payment_set_tracking(text, text) from public, anon, authenticated;
revoke all on function public.payment_record_result(text, text, text, numeric, text, text, text, text) from public, anon, authenticated;
grant execute on function public.payment_start(text, text, text, text) to service_role;
grant execute on function public.payment_set_tracking(text, text) to service_role;
grant execute on function public.payment_record_result(text, text, text, numeric, text, text, text, text) to service_role;
