-- Task 6.3: until online payments arrive (Phase 8), Shop customers pay when the
-- order is handed over: cash or mobile money, to the courier or at the pickup
-- point. Each order records that, plus whether it has been paid. Only a Shop
-- admin can mark an order as paid (orders are admin-only for updates already),
-- the database stamps who and when, and a cancelled order cannot be marked paid.

alter table public.orders
  add column if not exists payment_method text not null default 'pay_on_handover'
    check (payment_method in ('pay_on_handover')),
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid')),
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by text;

create or replace function private.guard_order_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- New orders always start unpaid, whatever the browser sent.
    new.payment_method := 'pay_on_handover';
    new.payment_status := 'unpaid';
    new.paid_at := null;
    new.paid_by := null;
    return new;
  end if;
  if new.payment_status is distinct from old.payment_status then
    if new.payment_status = 'paid' then
      if new.order_status = 'cancelled' then
        perform private.deny('A cancelled order cannot be marked as paid.');
      end if;
      new.paid_at := now();
      new.paid_by := private.app_uid();
    else
      new.paid_at := null;
      new.paid_by := null;
    end if;
  else
    new.paid_at := old.paid_at;
    new.paid_by := old.paid_by;
  end if;
  new.payment_method := old.payment_method;
  return new;
end;
$$;

drop trigger if exists orders_guard_payment on public.orders;
create trigger orders_guard_payment
  before insert or update on public.orders
  for each row execute function private.guard_order_payment();
