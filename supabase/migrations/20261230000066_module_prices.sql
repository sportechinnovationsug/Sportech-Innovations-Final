-- The administrator types the price of every module, in shillings. When every module has a price,
-- the price of the whole course is always their sum. Until then the course keeps its own price.
create or replace function private.course_modules_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or case when jsonb_typeof(p) <> 'array' then false else
    jsonb_array_length(p) <= 80 and octet_length(p::text) <= 40000
    and not exists (
      select 1 from jsonb_array_elements(p) m
      where jsonb_typeof(m) <> 'object'
        or coalesce(m ->> 'id', '') !~ '^[A-Za-z0-9_-]{1,64}$'
        or char_length(btrim(coalesce(m ->> 'title', ''))) not between 1 and 160
        or char_length(btrim(coalesce(m ->> 'year', ''))) not between 1 and 40
        or char_length(btrim(coalesce(m ->> 'semester', ''))) not between 1 and 40
        or char_length(coalesce(m ->> 'code', '')) > 60
        or case when m ? 'priceUgx' then
             case when jsonb_typeof(m -> 'priceUgx') = 'number' and m ->> 'priceUgx' ~ '^[1-9][0-9]{3,6}$'
               then (m ->> 'priceUgx')::integer > 5000000 else true end
           else false end)
    and (select count(*) = count(distinct m ->> 'id') from jsonb_array_elements(p) m)
  end
$$;

create function private.course_price_from_modules()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_sum numeric;
begin
  if new.is_free is true or new.modules is null or not private.course_modules_ok(new.modules) then return new; end if;
  select case when count(*) > 0 and count(*) = count(m ->> 'priceUgx') then sum((m ->> 'priceUgx')::numeric) end
    into v_sum from jsonb_array_elements(new.modules) m;
  if v_sum is not null then new.price_ugx := v_sum; end if;
  return new;
end $$;
revoke all on function private.course_price_from_modules() from public;
create trigger courses_price_from_modules before insert or update of modules, price_ugx, is_free on public.courses
  for each row execute function private.course_price_from_modules();

-- Saves the prices of all modules at once and makes the course a paid one. {"module id": price}
-- The access rules of courses decide who may do it (security invoker).
create function public.save_module_prices(p_course_id text, p_prices jsonb)
returns numeric language plpgsql security invoker set search_path = '' as $$
declare
  v_modules jsonb;
  v_total numeric;
begin
  select c.modules into v_modules from public.courses c where c.id = p_course_id for update;
  if not found then
    raise exception 'You cannot change this course.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_prices) is distinct from 'object' or coalesce(jsonb_array_length(v_modules), 0) = 0
     or exists (select 1 from jsonb_array_elements(v_modules) m where not p_prices ? (m ->> 'id')) then
    raise exception 'Every module needs a price.' using errcode = '22023';
  end if;
  select jsonb_agg(m || jsonb_build_object('priceUgx', p_prices -> (m ->> 'id')) order by n)
    into v_modules from jsonb_array_elements(v_modules) with ordinality t(m, n);
  if not private.course_modules_ok(v_modules) then
    raise exception 'A price is a whole number from 1,000 to 5,000,000 shillings.' using errcode = '22023';
  end if;
  update public.courses set modules = v_modules, is_free = false, updated_at = now()
    where id = p_course_id returning price_ugx into v_total;
  if not found then
    raise exception 'You cannot change this course.' using errcode = '42501';
  end if;
  return v_total;
end $$;
revoke all on function public.save_module_prices(text, jsonb) from public, anon;
grant execute on function public.save_module_prices(text, jsonb) to authenticated;
