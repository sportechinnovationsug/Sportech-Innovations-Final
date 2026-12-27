-- =====================================================================
-- Sportech Fitness, piece F5: training programmes.
--
-- The whole plan (weeks > days > exercises) is one JSON value, so a programme is always saved complete
-- or not at all. private.fitness_plan_ok checks its shape. fitness_programme_exercises, filled by a
-- trigger, lists the exercises each programme uses, so an exercise in use cannot be deleted.
-- Weeks, days and lines have fixed ids; people's progress will point to them (piece F10).
-- Until Fitness opens (piece F17), only Fitness administrators can read these tables.

create or replace function private.fitness_plan_ok(p_plan jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  w jsonb; d jsonb; i jsonb;
  ids text[] := '{}';
begin
  if p_plan is null or jsonb_typeof(p_plan) <> 'array' or jsonb_array_length(p_plan) > 12 or octet_length(p_plan::text) > 400000 then return false; end if;
  for w in select value from jsonb_array_elements(p_plan) loop
    ids := ids || (w ->> 'id');
    if jsonb_typeof(w -> 'days') is distinct from 'array' or jsonb_array_length(w -> 'days') > 7 then return false; end if;
    for d in select value from jsonb_array_elements(w -> 'days') loop
      ids := ids || (d ->> 'id');
      if jsonb_typeof(d -> 'rest') is distinct from 'boolean'
         or jsonb_typeof(d -> 'title') is distinct from 'string' or char_length(d ->> 'title') > 60
         or jsonb_typeof(d -> 'items') is distinct from 'array' or jsonb_array_length(d -> 'items') > 20
         or ((d -> 'rest')::boolean and jsonb_array_length(d -> 'items') > 0) then return false; end if;
      for i in select value from jsonb_array_elements(d -> 'items') loop
        ids := ids || (i ->> 'id');
        if (i ->> 'exercise')::uuid is null
           or (i ->> 'sets')::integer is null or (i ->> 'sets')::integer not between 1 and 10
           or (i ->> 'pause')::integer is null or (i ->> 'pause')::integer not between 0 and 600
           or (i ->> 'amount')::integer is null
           or not coalesce(case i ->> 'kind' when 'reps' then (i ->> 'amount')::integer between 1 and 200
                                             when 'seconds' then (i ->> 'amount')::integer between 5 and 3600 end, false)
        then return false; end if;
      end loop;
    end loop;
  end loop;
  return not exists (select 1 from unnest(ids) x where x is null or x !~ '^[A-Za-z0-9-]{8,40}$')
     and cardinality(ids) = (select count(distinct x) from unnest(ids) x);
exception when others then
  return false;
end;
$$;

create table public.fitness_programmes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  summary text not null default '' check (char_length(summary) <= 300),
  picture text check (char_length(picture) <= 200000 and picture ~ '^data:image/(png|jpeg|webp);base64,'),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  goal text not null check (goal in ('general', 'strength', 'endurance', 'speed', 'flexibility', 'match')),
  audience text not null check (audience in ('everyone', 'athletes', 'teams')),
  plan jsonb not null default '[]'::jsonb check (private.fitness_plan_ok(plan)),
  is_shown boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);
create unique index fitness_programmes_name_idx on public.fitness_programmes (lower(btrim(name)));

create table public.fitness_programme_exercises (
  programme_id uuid not null references public.fitness_programmes (id) on delete cascade,
  exercise_id uuid not null references public.fitness_exercises (id) on delete restrict,
  primary key (programme_id, exercise_id)
);
create index fitness_programme_exercises_exercise_idx on public.fitness_programme_exercises (exercise_id);

create or replace function private.fitness_plan_exercises(p_plan jsonb)
returns setof uuid
language sql
immutable
set search_path = ''
as $$
  select distinct (i.value ->> 'exercise')::uuid
    from jsonb_array_elements(p_plan) w, jsonb_array_elements(w.value -> 'days') d, jsonb_array_elements(d.value -> 'items') i;
$$;

-- A programme can be shown when it has a text, every week has a day, every training day has an
-- exercise, at least one exercise is planned, and all its exercises are shown themselves.
create or replace function private.check_fitness_programme()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_shown and private.fitness_plan_ok(new.plan) and (
       btrim(new.summary) = ''
       or not exists (select 1 from private.fitness_plan_exercises(new.plan))
       or exists (select 1 from jsonb_array_elements(new.plan) w where jsonb_array_length(w.value -> 'days') = 0)
       or exists (select 1 from jsonb_array_elements(new.plan) w, jsonb_array_elements(w.value -> 'days') d
                   where not (d.value -> 'rest')::boolean and jsonb_array_length(d.value -> 'items') = 0)
       or exists (select 1 from private.fitness_plan_exercises(new.plan) x
                   where not exists (select 1 from public.fitness_exercises e where e.id = x and e.is_shown)))
  then
    raise exception 'This programme is not complete yet.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.link_fitness_programme()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.fitness_programme_exercises where programme_id = new.id;
  insert into public.fitness_programme_exercises (programme_id, exercise_id)
    select new.id, x from private.fitness_plan_exercises(new.plan) x;
  return null;
end;
$$;

create or replace function private.keep_fitness_exercise()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.fitness_programme_exercises l join public.fitness_programmes p on p.id = l.programme_id
              where l.exercise_id = new.id and p.is_shown) then
    raise exception 'This exercise is used in a programme that is shown.' using errcode = '55006';
  end if;
  return new;
end;
$$;
revoke all on function private.check_fitness_programme(), private.link_fitness_programme(), private.keep_fitness_exercise()
  from public, anon, authenticated;

create trigger fitness_programmes_check before insert or update on public.fitness_programmes
  for each row execute function private.check_fitness_programme();
create trigger fitness_programmes_stamp before insert or update on public.fitness_programmes
  for each row execute function private.stamp_fitness_change();
create trigger a_require_confirmed_age before insert on public.fitness_programmes
  for each row execute function private.require_confirmed_age();
create trigger fitness_programmes_link after insert or update of plan on public.fitness_programmes
  for each row execute function private.link_fitness_programme();
create trigger fitness_exercises_keep before update of is_shown on public.fitness_exercises
  for each row when (old.is_shown and not new.is_shown) execute function private.keep_fitness_exercise();

alter table public.fitness_programmes enable row level security;
alter table public.fitness_programme_exercises enable row level security;
revoke all on public.fitness_programmes, public.fitness_programme_exercises from public, anon, authenticated;
grant select, insert, update, delete on public.fitness_programmes to authenticated;
grant select on public.fitness_programme_exercises to authenticated;
grant all on public.fitness_programmes, public.fitness_programme_exercises to service_role;
grant execute on function private.fitness_plan_ok(jsonb), private.fitness_plan_exercises(jsonb) to authenticated, service_role;

create policy fitness_programmes_admin on public.fitness_programmes for all to authenticated
  using ((select private.is_fitness_admin()))
  with check ((select private.is_fitness_admin()));
create policy fitness_programme_exercises_read on public.fitness_programme_exercises for select to authenticated
  using ((select private.is_fitness_admin()));
