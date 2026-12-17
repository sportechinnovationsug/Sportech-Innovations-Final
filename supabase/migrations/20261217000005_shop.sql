-- =====================================================================
-- Sportech Shop
-- Firestore: products, orders, pickup_locations
-- New: shop_delivery_zones (same fees as src/data/shopData.ts) and the
-- place_order() function that replaces the client-side Firestore
-- transaction. PostgREST has no client transactions, so order placement
-- must run in the database; it re-prices from the catalogue, which also
-- closes roadmap issues S2 (client pricing) and S3 (stock draining).
-- =====================================================================

create table public.products (
  id text primary key check (private.is_valid_id(id)),
  name text not null check (char_length(name) between 1 and 180),
  slug text not null check (char_length(slug) between 1 and 180),
  description text check (char_length(description) <= 4000),
  sport text not null
    check (sport in ('football', 'running', 'basketball', 'gym', 'combat', 'rugby', 'tennis', 'cycling', 'other')),
  sport_name text,
  segment text not null
    check (segment in ('training_gear', 'match_equipment', 'off_pitch_wear', 'recovery_gear', 'other')),
  segment_name text,
  image_url text not null,
  images jsonb,
  price numeric not null check (price between 0 and 100000000),
  currency text not null default 'UGX' check (currency = 'UGX'),
  stock_quantity integer not null check (stock_quantity between 0 and 1000000),
  sku text not null check (char_length(sku) between 1 and 80),
  is_active boolean not null default true,
  featured boolean,
  brand text,
  sizes jsonb,
  specs jsonb,
  category_id text,
  category_name text,
  sport_type text,
  last_order_id text,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create table public.pickup_locations (
  id text primary key check (private.is_valid_id(id)),
  name text not null check (char_length(name) between 1 and 160),
  address text not null check (char_length(address) between 1 and 300),
  district text not null,
  contact_phone text not null,
  contact_person text,
  operating_hours text not null,
  instructions text,
  is_active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create table public.shop_delivery_zones (
  name text primary key,
  fee numeric not null check (fee >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true
);

insert into public.shop_delivery_zones (name, fee, sort_order) values
  ('Kampala Central (City / Nakasero / Kololo)', 5000, 1),
  ('Kampala (Lugogo, Naguru, Bugolobi, Ntinda)', 7000, 2),
  ('Kampala Outer (Rubaga, Kawempe, Makindye)', 8000, 3),
  ('Wakiso / Entebbe / Nansana', 12000, 4),
  ('Mukono Sports Complex Region', 15000, 5),
  ('Jinja Sports Hub', 18000, 6),
  ('Mbarara / Western Uganda Hub', 25000, 7),
  ('Gulu / Northern Uganda Hub', 28000, 8),
  ('Kapchorwa High-Altitude Training Camp Delivery', 30000, 9);

-- items stays a JSON-encoded text array, exactly as ShopOrder.items today.
create table public.orders (
  id text primary key check (private.is_valid_id(id)),
  order_number text not null,
  customer_id text not null,
  customer_email text not null,
  customer_name text not null,
  customer_phone text not null,
  delivery_address text not null,
  district text not null,
  delivery_instructions text,
  fulfillment_type text check (fulfillment_type in ('delivery', 'pickup')),
  pickup_location_id text,
  pickup_location_name text,
  pickup_location_address text,
  pickup_contact_phone text,
  items text not null check (jsonb_typeof(items::jsonb) = 'array'),
  subtotal numeric not null check (subtotal >= 0),
  delivery_fee numeric not null check (delivery_fee >= 0),
  total_amount numeric not null check (total_amount >= 0),
  currency text not null default 'UGX' check (currency = 'UGX'),
  order_status text not null
    check (order_status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  extra jsonb not null default '{}'::jsonb
);
create index orders_customer_idx on public.orders (customer_id);

alter table public.products enable row level security;
alter table public.pickup_locations enable row level security;
alter table public.shop_delivery_zones enable row level security;
alter table public.orders enable row level security;

create policy products_select on public.products for select using (true);
create policy products_write on public.products for all
  using ((select private.is_shop_admin()))
  with check ((select private.is_shop_admin()));

create policy pickup_locations_select on public.pickup_locations for select using (true);
create policy pickup_locations_write on public.pickup_locations for all
  using ((select private.is_shop_admin()))
  with check ((select private.is_shop_admin()));

create policy shop_delivery_zones_select on public.shop_delivery_zones for select using (true);
create policy shop_delivery_zones_write on public.shop_delivery_zones for all
  using ((select private.is_shop_admin()))
  with check ((select private.is_shop_admin()));

create policy orders_select on public.orders for select
  using ((select private.is_shop_admin()) or customer_id = (select private.app_uid()));
-- No direct customer INSERT: orders are created only by place_order().
create policy orders_update on public.orders for update
  using ((select private.is_shop_admin()))
  with check ((select private.is_shop_admin()));
create trigger orders_guard_identity
  before update on public.orders
  for each row execute function private.guard_immutable_columns('id', 'customer_id');
create policy orders_delete on public.orders for delete
  using ((select private.is_shop_admin()));

-- ---------------------------------------------------------------------
-- place_order(order jsonb) -> orders row
-- Accepts the same ShopOrder object the checkout builds today.
-- Prices, line totals, subtotal and delivery fee are recalculated from
-- the database; stock is checked and decremented atomically.
-- ---------------------------------------------------------------------
create or replace function public.place_order(p_order jsonb)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text := private.app_uid();
  v_items_in jsonb;
  v_item jsonb;
  v_product public.products;
  v_qty integer;
  v_snapshots jsonb := '[]'::jsonb;
  v_reserved jsonb := '{}'::jsonb;
  v_already integer;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_fulfillment text := coalesce(nullif(p_order ->> 'fulfillmentType', ''), 'delivery');
  v_district text := coalesce(p_order ->> 'district', '');
  v_order_id text;
  v_now timestamptz := now();
  v_row public.orders;
begin
  if auth.uid() is null then
    perform private.deny('Authentication required to perform placing a shop order.');
  end if;
  if not private.is_not_suspended() then
    perform private.deny('Your account cannot place orders.');
  end if;
  if p_order ? 'customerId' and nullif(p_order ->> 'customerId', '') is not null
     and p_order ->> 'customerId' <> v_uid then
    perform private.deny('Access denied: cannot act on behalf of another user for placing a shop order.');
  end if;

  v_items_in := case jsonb_typeof(p_order -> 'items')
                  when 'string' then (p_order ->> 'items')::jsonb
                  else p_order -> 'items'
                end;
  if v_items_in is null or jsonb_typeof(v_items_in) <> 'array' or jsonb_array_length(v_items_in) = 0 then
    raise exception 'Your cart is empty.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(v_items_in) loop
    v_qty := floor(coalesce((v_item ->> 'quantity')::numeric, 0));
    if v_qty <= 0 then
      raise exception 'Invalid order item quantity.' using errcode = '22023';
    end if;

    select * into v_product from public.products p
      where p.id = v_item ->> 'productId'
      for update;
    if not found or not v_product.is_active then
      raise exception 'A product in your cart is no longer available.' using errcode = '22023';
    end if;
    v_already := coalesce((v_reserved ->> v_product.id)::integer, 0);
    if v_product.stock_quantity < v_already + v_qty then
      raise exception 'Insufficient stock for % (% remaining).', v_product.name,
        v_product.stock_quantity - v_already
        using errcode = '22023';
    end if;
    v_reserved := v_reserved || jsonb_build_object(v_product.id, v_already + v_qty);

    v_subtotal := v_subtotal + v_product.price * v_qty;
    v_snapshots := v_snapshots || jsonb_strip_nulls(jsonb_build_object(
      'productId', v_product.id,
      'productName', v_product.name,
      'unitPrice', v_product.price,
      'quantity', v_qty,
      'lineTotal', v_product.price * v_qty,
      'imageUrl', v_product.image_url,
      'sport', v_product.sport,
      'segment', v_product.segment,
      'selectedSize', nullif(v_item ->> 'selectedSize', '')
    ));
  end loop;

  -- Delivery fee: same rule as ShopCheckoutModal.tsx
  if v_fulfillment = 'pickup' then
    v_fee := 0;
  elsif position('Kampala Central' in v_district) > 0 and v_subtotal >= 250000 then
    v_fee := 0;
  else
    select z.fee into v_fee from public.shop_delivery_zones z where z.name = v_district and z.is_active;
    if not found then
      select z.fee into v_fee from public.shop_delivery_zones z where z.is_active order by z.sort_order limit 1;
    end if;
  end if;

  v_order_id := coalesce(nullif(regexp_replace(coalesce(p_order ->> 'id', ''), '[^a-zA-Z0-9_-]', '-', 'g'), ''),
                         private.gen_id());

  insert into public.orders (
    id, order_number, customer_id, customer_email, customer_name, customer_phone,
    delivery_address, district, delivery_instructions, fulfillment_type,
    pickup_location_id, pickup_location_name, pickup_location_address, pickup_contact_phone,
    items, subtotal, delivery_fee, total_amount, currency, order_status, created_at, updated_at
  ) values (
    v_order_id,
    coalesce(nullif(p_order ->> 'orderNumber', ''),
             'SPT-' || to_char(v_now, 'YYMMDD') || '-' || (1000 + floor(random() * 9000))::int),
    v_uid,
    coalesce(nullif(p_order ->> 'customerEmail', ''), auth.jwt() ->> 'email', ''),
    p_order ->> 'customerName',
    p_order ->> 'customerPhone',
    p_order ->> 'deliveryAddress',
    v_district,
    nullif(p_order ->> 'deliveryInstructions', ''),
    v_fulfillment,
    nullif(p_order ->> 'pickupLocationId', ''),
    nullif(p_order ->> 'pickupLocationName', ''),
    nullif(p_order ->> 'pickupLocationAddress', ''),
    nullif(p_order ->> 'pickupContactPhone', ''),
    v_snapshots::text,
    v_subtotal,
    v_fee,
    v_subtotal + v_fee,
    'UGX',
    'pending',
    v_now,
    v_now
  ) returning * into v_row;

  for v_item in select value from jsonb_array_elements(v_snapshots) loop
    update public.products
       set stock_quantity = stock_quantity - (v_item ->> 'quantity')::integer,
           last_order_id = v_order_id,
           updated_at = v_now
     where id = v_item ->> 'productId';
  end loop;

  return v_row;
end;
$$;

revoke all on function public.place_order(jsonb) from public, anon;
grant execute on function public.place_order(jsonb) to authenticated;
grant execute on all functions in schema private to anon, authenticated, service_role;
