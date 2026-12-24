-- Fix N1 (final verification audit, 24 Dec 2026): a paid order is never
-- cancelled without its money being dealt with.
--
-- 1. A customer can no longer cancel an order that is already paid online
--    (or has a refund in progress). Before, a direct request to
--    cancel_my_order cancelled it and returned the stock while the payment
--    stayed "paid", with no refund and no alert. The Shop screen already hid
--    the button; now the server refuses too. The customer contacts the Shop,
--    which cancels the order and refunds the payment.
-- 2. A payment that Pesapal confirms after the order was cancelled (the
--    customer cancelled while paying) is flagged on the payment
--    (paid_after_cancel), shown in the admin Payments list, and both the
--    customer and the Shop admins get a notification so it is refunded.

alter table public.payments
  add column if not exists paid_after_cancel boolean not null default false;

-- 1. Customers cannot cancel paid orders.
create or replace function public.cancel_my_order(p_order_id text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text := private.app_uid();
  v_order public.orders;
begin
  if v_uid is null then
    perform private.deny('Please sign in to cancel an order.');
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.customer_id <> v_uid then
    perform private.deny('Order not found.');
  end if;
  if v_order.order_status <> 'pending' then
    perform private.deny('This order is already being prepared, so it can no longer be cancelled online. Please contact the Shop.');
  end if;
  if v_order.payment_status in ('paid', 'refunded')
     or exists (
       select 1 from public.payments p
        where p.purpose = 'shop_order' and p.target_id = v_order.id
          and p.status in ('paid', 'refund_requested', 'refunded')
     ) then
    perform private.deny('This order is already paid, so it cannot be cancelled online. Please contact Sportech Shop: they will cancel it and refund your payment.');
  end if;
  update public.orders
     set order_status = 'cancelled', updated_at = now()
   where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.cancel_my_order(text) from public, anon;
grant execute on function public.cancel_my_order(text) to authenticated;

-- 2. A payment confirmed after the order was cancelled is flagged and announced.
create or replace function private.mark_order_paid_after_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_amount text := new.currency || ' ' || to_char(new.amount, 'FM999,999,999,990');
  v_admin record;
begin
  select * into v_order from public.orders o
   where o.id = new.target_id and o.customer_id = new.user_id;
  if not found then
    return new;
  end if;

  if v_order.order_status = 'cancelled' then
    update public.payments set paid_after_cancel = true, updated_at = now() where id = new.id;
    perform private.notify(new.user_id, 'shop', 'payment_after_cancel',
      'Payment received for a cancelled order',
      'Your payment of ' || v_amount || ' for order ' || coalesce(v_order.order_number, '') ||
      ' arrived after the order was cancelled. Sportech Shop will refund it to you.',
      'shop-orders', new.id);
    for v_admin in
      select a.id from public.admins a
       where a.status = 'active'
         and a.assigned_platforms is not null
         and ('all' = any (a.assigned_platforms) or 'sportech-shop' = any (a.assigned_platforms))
    loop
      perform private.notify(v_admin.id, 'shop', 'payment_after_cancel',
        'Refund needed: payment on a cancelled order',
        'A payment of ' || v_amount || ' arrived for order ' || coalesce(v_order.order_number, '') ||
        ', which was already cancelled. Open the Shop admin console, Payments, and press "Request refund".',
        null, new.id);
    end loop;
    return new;
  end if;

  update public.orders o
     set payment_status = 'paid', payment_method = 'pesapal'
   where o.id = v_order.id
     and o.payment_status = 'unpaid';
  return new;
end;
$$;
revoke all on function private.mark_order_paid_after_payment() from public, anon, authenticated;

-- The admin Payments list shows the new flag (return type changes, so recreate).
drop function if exists public.admin_payments_list();
create function public.admin_payments_list()
returns table (
  id text, created_at timestamptz, service text, purpose text, target_id text,
  description text, amount numeric, currency text, status text, provider_mode text,
  payment_method text, confirmation_code text, provider_tracking_id text,
  paid_at timestamptz, refund_reason text, refund_requested_at timestamptz,
  refund_sent_at timestamptz, refund_error text, refunded_at timestamptz,
  customer_name text, customer_email text, paid_after_cancel boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.created_at, p.service, p.purpose, p.target_id, p.description, p.amount, p.currency,
         p.status, p.provider_mode, p.payment_method, p.confirmation_code, p.provider_tracking_id,
         p.paid_at, p.refund_reason, p.refund_requested_at, p.refund_sent_at, p.refund_error, p.refunded_at,
         pr.display_name, pr.email, p.paid_after_cancel
    from public.payments p
    left join public.profiles pr on pr.app_uid = p.user_id
   where private.can_admin_payment(p.service)
   order by p.created_at desc
   limit 1000;
$$;
revoke all on function public.admin_payments_list() from public, anon;
grant execute on function public.admin_payments_list() to authenticated;
