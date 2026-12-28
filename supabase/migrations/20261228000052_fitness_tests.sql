-- =====================================================================
-- Sportech Fitness, piece F12: fitness tests, such as push-ups in one minute, and the own results.
--
-- Fitness administrators manage the tests; a test can only be shown when it has a video, a step and a
-- safety tip, like an exercise. People save results with fitness_save_test_result, which needs the health
-- questions (piece F9). Results are private: only the person reads them, not even administrators.
-- The rows go away with the account (also in private.delete_child, which deletes the auth user).

create table public.fitness_tests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  steps text[] not null default '{}' check (private.short_texts(steps, 8, 160)),
  safety_tips text[] not null default '{}' check (private.short_texts(safety_tips, 5, 160)),
  -- times: how many; hold: seconds, longer is better; race: seconds, shorter is better; distance: metres.
  measure text not null check (measure in ('times', 'hold', 'race', 'distance')),
  -- How long the test lasts, for example 60 for push-ups in one minute. Empty: no time limit.
  time_limit integer check (time_limit between 5 and 3600),
  equipment text not null default 'none' check (equipment in ('none', 'simple', 'field')),
  equipment_note text check (char_length(equipment_note) <= 80),
  is_shown boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint fitness_tests_time_limit_fits check (time_limit is null or measure in ('times', 'distance')),
  constraint fitness_tests_shown_is_complete
    check (not is_shown or (youtube_id is not null and cardinality(steps) > 0 and cardinality(safety_tips) > 0))
);
create unique index fitness_tests_name_idx on public.fitness_tests (lower(btrim(name)));

-- Five tests to start with, hidden until an administrator has read them and added a video.
insert into public.fitness_tests (name, measure, time_limit, equipment, equipment_note, steps, safety_tips) values
  ('Push-ups in 1 minute', 'times', 60, 'none', null,
   array['Hands under your shoulders, body straight', 'Go down until your elbows are bent, then push up', 'Do as many as you can in 1 minute', 'Count only the good ones'],
   array['Warm up for 5 minutes first', 'Do not let your back sink', 'Stop if your shoulders, wrists or chest hurt']),
  ('Sit-ups in 1 minute', 'times', 60, 'none', null,
   array['Lie on your back with bent knees and flat feet', 'Cross your arms over your chest', 'Sit up, then go down slowly', 'Do as many as you can in 1 minute'],
   array['Warm up for 5 minutes first', 'Do not pull your head or neck', 'Stop if your back hurts']),
  ('Plank', 'hold', null, 'none', null,
   array['Rest on your elbows and toes', 'Keep your body in one straight line', 'Stop the clock when your hips sink or rise'],
   array['Keep breathing', 'Stop if your back or shoulders hurt']),
  ('Standing long jump', 'distance', null, 'field', 'Soft, flat ground and a measuring tape',
   array['Stand behind a line, feet side by side', 'Swing your arms and jump forward with both feet', 'Measure from the line to the heel that is closest to it', 'Jump 3 times and save the best jump'],
   array['Warm up for 5 minutes first', 'Land with bent knees', 'Do not jump on a wet or hard floor']),
  ('20 metre sprint', 'race', null, 'field', '20 metres marked, and a friend with the phone',
   array['Mark a start line and a finish line, 20 metres apart', 'Your friend stands at the finish with the phone', 'Your friend says go and starts the clock', 'Run as fast as you can past the finish line'],
   array['Warm up for 10 minutes first', 'Leave 10 free metres after the finish to slow down', 'Run on flat, dry ground', 'Stop if a muscle hurts']);

create trigger fitness_tests_stamp before insert or update on public.fitness_tests
  for each row execute function private.stamp_fitness_change();
create trigger a_require_confirmed_age before insert on public.fitness_tests
  for each row execute function private.require_confirmed_age();
alter table public.fitness_tests enable row level security;
revoke all on public.fitness_tests from public, anon, authenticated;
grant select, insert, update, delete on public.fitness_tests to authenticated;
grant all on public.fitness_tests to service_role;
create policy fitness_tests_admin on public.fitness_tests for all to authenticated
  using ((select private.is_fitness_admin()))
  with check ((select private.is_fitness_admin()));

create table public.fitness_test_results (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  test_id uuid references public.fitness_tests (id) on delete set null,
  -- Kept with the result, so the own history stays readable when a test is deleted.
  test_name text not null,
  measure text not null,
  value numeric(8, 2) not null check (value >= 0),
  done_at timestamptz not null default now()
);
create index fitness_test_results_user_idx on public.fitness_test_results (user_id, done_at desc);
create index fitness_test_results_test_idx on public.fitness_test_results (test_id);
alter table public.fitness_test_results enable row level security;
revoke all on public.fitness_test_results from public, anon, authenticated;
grant select, delete on public.fitness_test_results to authenticated;
grant all on public.fitness_test_results to service_role;
create policy fitness_test_results_own on public.fitness_test_results for select to authenticated
  using (user_id = (select auth.uid()));
-- A wrongly typed result can be taken away by the person.
create policy fitness_test_results_delete_own on public.fitness_test_results for delete to authenticated
  using (user_id = (select auth.uid()));
create trigger a_require_confirmed_age before insert on public.fitness_test_results
  for each row execute function private.require_confirmed_age();

-- Old and new results must stay comparable: with results, the way of measuring is fixed.
create or replace function private.keep_test_measure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.measure, new.time_limit) is distinct from (old.measure, old.time_limit)
     and exists (select 1 from public.fitness_test_results r where r.test_id = old.id) then
    raise exception 'People already saved results for this test.' using errcode = '55006';
  end if;
  return new;
end;
$$;
revoke all on function private.keep_test_measure() from public, anon, authenticated;
create trigger fitness_tests_keep_measure before update on public.fitness_tests
  for each row execute function private.keep_test_measure();

create or replace function public.fitness_test_list()
returns table (id uuid, name text, youtube_id text, steps text[], safety_tips text[], measure text, time_limit integer,
               equipment text, equipment_note text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.youtube_id, t.steps, t.safety_tips, t.measure, t.time_limit, t.equipment, t.equipment_note
    from public.fitness_tests t
   where t.is_shown and (select private.can_see_fitness())
   order by t.name
   limit 100;
$$;

-- The id is made on the phone, so sending it twice after a bad connection counts once.
create or replace function public.fitness_save_test_result(p_id uuid, p_test uuid, p_value numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.fitness_tests;
begin
  if auth.uid() is null or not private.can_see_fitness() then perform private.deny('Please sign in first.'); end if;
  if private.fitness_health_date(auth.uid()) is null then perform private.deny('Please answer the health questions first.'); end if;
  if p_id is null then raise exception 'Something is missing.' using errcode = '22023'; end if;
  if exists (select 1 from public.fitness_test_results r where r.id = p_id and r.user_id = auth.uid()) then return; end if;
  -- Also when the test was hidden in the meantime: the person did it.
  select * into t from public.fitness_tests where id = p_test;
  if t.id is null then raise exception 'This test is no longer available.' using errcode = 'P0002'; end if;
  if p_value is null or p_value <> round(p_value, 2) or not (case t.measure
       when 'times' then p_value between 0 and 2000 and p_value = trunc(p_value)
       when 'distance' then p_value between 0.01 and 50000
       else p_value between 0.1 and 21600 end) then
    raise exception 'This result is not possible.' using errcode = '22023';
  end if;
  if (select count(*) from public.fitness_test_results r where r.user_id = auth.uid() and r.done_at > now() - interval '1 day') >= 30 then
    perform private.deny('That is enough testing for one day. Please rest.');
  end if;
  insert into public.fitness_test_results (id, user_id, test_id, test_name, measure, value)
    values (p_id, auth.uid(), t.id, t.name, t.measure, p_value);
end;
$$;

revoke all on function public.fitness_test_list(), public.fitness_save_test_result(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.fitness_test_list() to anon, authenticated;
grant execute on function public.fitness_save_test_result(uuid, uuid, numeric) to authenticated;
