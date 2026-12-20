-- Task 8.4: Shop customers can pay for an order online with Pesapal.
--
-- * Orders can now be paid 'pesapal' as well as 'pay_on_handover'. Only the server
--   (the confirmed-payment trigger below) can set 'pesapal'.
-- * When the server records a confirmed Pesapal payment for a Shop order, the
--   order is marked paid automatically (the customer is notified by the existing
--   order trigger). A cancelled order is left alone: that payment needs a refund
--   (task 8.5).
-- * An online payment cannot be undone with the admin's "Undo" button; only a
--   refund reverses it.

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('pay_on_handover', 'pesapal'));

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
    if new.payment_status = 'paid' then
      if new.order_status = 'cancelled' then
        perform private.deny('A cancelled order cannot be marked as paid.');
      end if;
      new.paid_at := now();
      new.paid_by := coalesce(private.app_uid(), case when trusted then 'pesapal' end);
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

create or replace function private.mark_order_paid_after_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders o
     set payment_status = 'paid', payment_method = 'pesapal'
   where o.id = new.target_id
     and o.customer_id = new.user_id
     and o.payment_status = 'unpaid'
     and o.order_status <> 'cancelled';
  return new;
end;
$$;
revoke all on function private.mark_order_paid_after_payment() from public, anon, authenticated;

drop trigger if exists payments_mark_order_paid on public.payments;
create trigger payments_mark_order_paid
  after update of status on public.payments
  for each row
  when (new.purpose = 'shop_order' and new.status = 'paid' and old.status is distinct from 'paid')
  execute function private.mark_order_paid_after_payment();
