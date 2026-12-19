-- Task 6.2: stock goes back when an order is cancelled, and customers can
-- cancel their own orders while they are still waiting (status 'pending').
--
-- Before: place_order took the stock away, but cancelling (or deleting) an order
-- never gave it back, so every cancelled order lost stock for good. Customers had
-- no way to cancel at all.

-- Put the quantities of an order's items back on the shelf.
create or replace function private.restock_order_items(p_items text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  for v_item in select value from jsonb_array_elements(p_items::jsonb) loop
    if (v_item ->> 'productId') is not null
       and coalesce((v_item ->> 'quantity')::numeric, 0) > 0 then
      update public.products
         set stock_quantity = stock_quantity + floor((v_item ->> 'quantity')::numeric)::integer
       where id = v_item ->> 'productId';
    end if;
  end loop;
end;
$$;

-- A cancelled order stays cancelled (its stock is already back on the shelf).
create or replace function private.guard_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.order_status = 'cancelled' and new.order_status <> 'cancelled'
     and not private.is_trusted_backend() then
    perform private.deny('A cancelled order cannot be reopened. Please ask the customer to place a new order.');
  end if;
  return new;
end;
$$;

drop trigger if exists orders_guard_status_change on public.orders;
create trigger orders_guard_status_change
  before update of order_status on public.orders
  for each row execute function private.guard_order_status_change();

create or replace function private.restock_on_order_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.order_status <> 'cancelled' and new.order_status = 'cancelled' then
      perform private.restock_order_items(old.items);
    end if;
    return new;
  end if;
  -- DELETE: an order removed before it was delivered gives its stock back.
  if old.order_status in ('pending', 'confirmed', 'processing') then
    perform private.restock_order_items(old.items);
  end if;
  return old;
end;
$$;

drop trigger if exists orders_restock_on_cancel on public.orders;
create trigger orders_restock_on_cancel
  after update of order_status or delete on public.orders
  for each row execute function private.restock_on_order_cancel();

-- Customers cancel their own waiting order.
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
  update public.orders
     set order_status = 'cancelled', updated_at = now()
   where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

revoke all on function public.cancel_my_order(text) from public, anon;
grant execute on function public.cancel_my_order(text) to authenticated;
revoke all on function private.restock_order_items(text) from public, anon, authenticated;
