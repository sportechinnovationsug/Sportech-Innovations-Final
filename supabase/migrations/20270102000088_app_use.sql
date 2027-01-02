-- Monitoring Centre, step 5 (owner's plan of 2 Jan 2027): how the application is used, in numbers only.
--
-- * private.use_counts holds one number for each day and thing: no person, no visitor, no device number, no IP address,
--   and nothing that connects two numbers. Numbers are kept for 90 days.
-- * Visitors: a browser remembers the date of its last visit and tells, once a day, how many days ago that was ('new' or
--   'd1' to 'd90'). That is enough to count each device once in any time, without a number for the device.
-- * Words that were searched and not found are shown only when they came at least three times, and deleted after 7 days
--   when they did not. An email address, a long number or the name of somebody with an account is never kept.

create table private.use_counts (
  on_day date not null,
  -- visit: phone, tablet, computer. hour: 00 to 23 in Uganda. page: a page, course:<id> or product:<id>.
  -- device: how many days after the last visit.
  -- search / none: where somebody searched, and found nothing. nothing: 'where|words'. step: see src/utils/appUse.ts.
  kind text not null check (kind in ('visit', 'hour', 'page', 'search', 'none', 'nothing', 'step', 'device')),
  name text not null check (char_length(name) between 1 and 120),
  n integer not null default 1,
  primary key (on_day, kind, name)
);
alter table private.use_counts enable row level security;
revoke all on private.use_counts from public, anon, authenticated;
-- Words that the monitoring team removed. Only their code is kept, so that they do not come back.
create table private.use_removed (code text primary key, at timestamptz not null default now());
alter table private.use_removed enable row level security;
revoke all on private.use_removed from public, anon, authenticated;

-- True when the words are, or hold, the name of somebody with an account.
create or replace function private.holds_a_name(p_words text)
returns boolean language sql stable security definer set search_path = '' as $$
  with w as (select array(select distinct x from regexp_split_to_table(lower(p_words), '[^[:alnum:]]+') x where char_length(x) >= 3) words)
  select exists (
    select 1 from w, public.profiles p, lateral (select array(select distinct x from regexp_split_to_table(lower(coalesce(p.display_name, '')), '[^[:alnum:]]+') x where char_length(x) >= 3) names) n
     where (select count(*) from unnest(n.names) x where x = any (w.words)) >= case when cardinality(w.words) = 1 then 1 else 2 end);
$$;
revoke all on function private.holds_a_name(text) from public, anon, authenticated;

-- Called by the Worker only, with up to 30 counters: [{"k": "page", "n": "courses", "c": 1}]. What does not fit is left out.
create or replace function public.use_count_add(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  x jsonb;
  v_kind text;
  v_name text;
  v_count integer;
  v_day date := private.uganda_today();
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 30 then return; end if;
  -- The same order in every call, so that two calls never wait for each other.
  for x in select e from jsonb_array_elements(p) e where jsonb_typeof(e) = 'object' order by e ->> 'k', e ->> 'n' loop
    v_kind := x ->> 'k';
    v_name := lower(btrim(coalesce(x ->> 'n', '')));
    v_count := case when x ->> 'c' ~ '^[0-9]{1,2}$' then greatest(1, least(20, (x ->> 'c')::integer)) else 1 end;
    if coalesce(v_kind, '') not in ('visit', 'page', 'search', 'none', 'nothing', 'step', 'device') then continue; end if;
    if v_kind = 'page' then v_name := btrim(x ->> 'n'); end if; -- The id of a course keeps its capital letters.
    if not coalesce(case v_kind
         when 'visit' then v_name in ('phone', 'tablet', 'computer')
         when 'page' then v_name ~ '^[a-z-]{2,40}$' or v_name ~ '^(course|product):[A-Za-z0-9_-]{1,100}$'
         when 'nothing' then v_name ~ '^(courses|shop|podcast|help|news)\|.{3,40}$' and v_name !~ '@|[0-9]([ .-]?[0-9]){5}|https?:|[[:cntrl:]]'
         when 'device' then v_name ~ '^(new|d([1-9]|[1-8][0-9]|90))$'
         when 'step' then v_name ~ '^[a-z_]{2,30}$'
         else v_name in ('courses', 'shop', 'podcast', 'help', 'news') end, false) then continue; end if;
    -- Only courses and products that exist.
    if v_name like 'course:%' and v_kind = 'page' and not exists (select 1 from public.courses c where c.id = substr(v_name, 8)) then continue; end if;
    if v_name like 'product:%' and v_kind = 'page' and not exists (select 1 from public.products r where r.id = substr(v_name, 9)) then continue; end if;
    if v_kind = 'nothing' and (exists (select 1 from private.use_removed b where b.code = md5(v_name)) or private.holds_a_name(substr(v_name, strpos(v_name, '|') + 1))) then continue; end if;
    -- Nobody can fill the table with invented names.
    if not exists (select 1 from private.use_counts u where u.on_day = v_day and u.kind = v_kind and u.name = v_name)
       and (select count(*) from private.use_counts u where u.on_day = v_day and u.kind = v_kind) >= 500 then continue; end if;
    insert into private.use_counts as u (on_day, kind, name, n) values (v_day, v_kind, v_name, v_count)
    on conflict (on_day, kind, name) do update set n = least(u.n::bigint + v_count, 2000000000);
    if v_kind = 'visit' then
      insert into private.use_counts as u (on_day, kind, name, n) values (v_day, 'hour', to_char(now() at time zone 'Africa/Kampala', 'HH24'), v_count)
      on conflict (on_day, kind, name) do update set n = least(u.n::bigint + v_count, 2000000000);
    end if;
  end loop;
end $$;
revoke all on function public.use_count_add(jsonb) from public, anon, authenticated;
grant execute on function public.use_count_add(jsonb) to service_role;

create or replace function public.monitor_use(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_days integer := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_today date := private.uganda_today();
  v_from date := v_today - v_days + 1;
  v_since date := (select min(on_day) from private.use_counts);
begin
  perform private.need_monitor();
  return jsonb_build_object('days', v_days, 'since', v_since,
    'visits', jsonb_build_object(
      'total', (select coalesce(sum(n), 0) from private.use_counts where kind = 'visit' and on_day >= v_from),
      -- A device counts on its first day in this time: when its last visit was before the time began.
      'visitors', (select coalesce(sum(u.n), 0) from private.use_counts u where u.kind = 'device' and u.on_day >= v_from and (u.name = 'new' or u.on_day - substr(u.name, 2)::integer < v_from)),
      'fresh', (select coalesce(sum(u.n), 0) from private.use_counts u where u.kind = 'device' and u.on_day >= v_from and u.name = 'new'),
      -- The same number of days before, only when all of them were counted.
      'before', case when v_since <= v_from - v_days then (select coalesce(sum(n), 0) from private.use_counts where kind = 'visit' and on_day >= v_from - v_days and on_day < v_from) end,
      'steps', (select jsonb_agg(jsonb_build_object('from', d.day, 'n', coalesce((select sum(u.n) from private.use_counts u where u.kind = 'visit' and u.on_day = d.day), 0), 'v', coalesce((select sum(u.n) from private.use_counts u where u.kind = 'device' and u.on_day = d.day), 0)) order by d.day) from (select generate_series(v_from, v_today, interval '1 day')::date as day) d),
      'devices', coalesce((select jsonb_object_agg(g.name, g.n) from (select name, sum(n) n from private.use_counts where kind = 'visit' and on_day >= v_from group by name) g), '{}'::jsonb),
      'hours', coalesce((select jsonb_object_agg(g.name, g.n) from (select name, sum(n) n from private.use_counts where kind = 'hour' and on_day >= v_from group by name) g), '{}'::jsonb)),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'n', g.n) order by g.n desc, g.name) from (select name, sum(n) n from private.use_counts where kind = 'page' and on_day >= v_from and name !~ ':' group by name order by 2 desc, 1 limit 20) g), '[]'::jsonb),
    'courses', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce((select c.title from public.courses c where c.id = substr(g.name, 8)), 'A course that was removed'), 'n', g.n) order by g.n desc, g.name) from (select name, sum(n) n from private.use_counts where kind = 'page' and on_day >= v_from and name like 'course:%' group by name order by 2 desc, 1 limit 10) g), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce((select c.name from public.products c where c.id = substr(g.name, 9)), 'A product that was removed'), 'n', g.n) order by g.n desc, g.name) from (select name, sum(n) n from private.use_counts where kind = 'page' and on_day >= v_from and name like 'product:%' group by name order by 2 desc, 1 limit 10) g), '[]'::jsonb),
    'searches', coalesce((select jsonb_agg(jsonb_build_object('place', g.name, 'n', g.n, 'none', g.none) order by g.n desc, g.name) from (
      select name, coalesce(sum(n) filter (where kind = 'search'), 0) n, coalesce(sum(n) filter (where kind = 'none'), 0) none from private.use_counts where kind in ('search', 'none') and on_day >= v_from group by name) g), '[]'::jsonb),
    'nothing', coalesce((select jsonb_agg(jsonb_build_object('place', split_part(g.name, '|', 1), 'words', substr(g.name, strpos(g.name, '|') + 1), 'n', g.n) order by g.n desc, g.name) from (
      select name, sum(n) n from private.use_counts where kind = 'nothing' and on_day >= v_from group by name having sum(n) >= 3 order by 2 desc, 1 limit 40) g), '[]'::jsonb),
    'steps', coalesce((select jsonb_object_agg(g.name, g.n) from (select name, sum(n) n from private.use_counts where kind = 'step' and on_day >= v_from group by name) g), '{}'::jsonb)
      || jsonb_build_object('joined', (select count(*) from private.people_log l where l.kind = 'joined' and l.happened_at >= greatest(v_from, coalesce(v_since, v_today + 1))::timestamp at time zone 'Africa/Kampala')));
end $$;
revoke all on function public.monitor_use(integer) from public, anon;
grant execute on function public.monitor_use(integer) to authenticated;

-- Removes words that should not be there, on every day, and keeps them away.
create or replace function public.monitor_use_remove(p_place text, p_words text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text := lower(p_place || '|' || p_words);
begin
  perform private.need_monitor();
  delete from private.use_counts u where u.kind = 'nothing' and u.name = v_name;
  if found then insert into private.use_removed (code) values (md5(v_name)) on conflict do nothing; end if;
end $$;
revoke all on function public.monitor_use_remove(text, text) from public, anon;
grant execute on function public.monitor_use_remove(text, text) to authenticated;

-- The cleaning that runs every few minutes now also removes numbers older than 90 days.
create or replace function private.clean_security()
returns void language sql security definer set search_path = '' as $$
  delete from private.admin_record where id in (select r.id from private.admin_record r where r.id < (select max(m.id) from private.admin_record m) and r.at < now() - interval '1 year' order by r.id limit 500);
  delete from private.security_events e where e.on_day < private.uganda_today() - 365 or (not e.shown and e.on_day < private.uganda_today() - 7);
  delete from private.use_counts u where u.on_day < private.uganda_today() - 90;
  delete from private.use_counts u where u.kind = 'nothing' and u.name in (select o.name from private.use_counts o where o.kind = 'nothing' group by o.name having sum(o.n) < 3 and max(o.on_day) < private.uganda_today() - 7);
$$;
revoke all on function private.clean_security() from public, anon, authenticated;
