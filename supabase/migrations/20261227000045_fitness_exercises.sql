-- =====================================================================
-- Sportech Fitness, piece F4: the exercise library.
--
-- Fitness administrators add exercises: a name, a YouTube video, an optional small picture, short steps
-- and safety tips. New exercises are hidden; one can only be shown when it has a video, a step and a
-- safety tip. Until Fitness opens (piece F17), only Fitness administrators can read the table.

create or replace function private.short_texts(p_texts text[], p_most integer, p_length integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_texts is not null and cardinality(p_texts) <= p_most
     and not exists (select 1 from unnest(p_texts) t where t is null or char_length(btrim(t)) not between 1 and p_length);
$$;

create table public.fitness_exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  picture text check (char_length(picture) <= 200000 and picture ~ '^data:image/(png|jpeg|webp);base64,'),
  steps text[] not null default '{}' check (private.short_texts(steps, 8, 160)),
  safety_tips text[] not null default '{}' check (private.short_texts(safety_tips, 5, 160)),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  body_part text not null check (body_part in ('whole_body', 'legs', 'core', 'chest', 'back', 'arms', 'heart', 'flexibility')),
  equipment text not null check (equipment in ('none', 'simple', 'field')),
  equipment_note text check (char_length(equipment_note) <= 80),
  is_shown boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint fitness_exercises_shown_is_complete
    check (not is_shown or (youtube_id is not null and cardinality(steps) > 0 and cardinality(safety_tips) > 0))
);
create unique index fitness_exercises_name_idx on public.fitness_exercises (lower(btrim(name)));

create or replace function private.stamp_fitness_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := private.app_uid();
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end;
$$;
create trigger fitness_exercises_stamp before insert or update on public.fitness_exercises
  for each row execute function private.stamp_fitness_change();
create trigger a_require_confirmed_age before insert on public.fitness_exercises
  for each row execute function private.require_confirmed_age();

alter table public.fitness_exercises enable row level security;
revoke all on public.fitness_exercises from public, anon, authenticated;
grant select, insert, update, delete on public.fitness_exercises to authenticated;
grant all on public.fitness_exercises to service_role;
grant execute on function private.short_texts(text[], integer, integer), private.is_fitness_admin() to authenticated, service_role;

create policy fitness_exercises_admin on public.fitness_exercises for all to authenticated
  using ((select private.is_fitness_admin()))
  with check ((select private.is_fitness_admin()));
