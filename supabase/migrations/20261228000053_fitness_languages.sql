-- =====================================================================
-- Sportech Fitness, piece F13: the language a session is made in.
--
-- The owner and the trainers make exercises, programmes and tests in English, Luganda or Swahili, and
-- people choose the language they want in the lists. A video in Luganda or Swahili can only be shown when
-- the administrator confirms that it has English captions. The same name may be used once in each language.

alter table public.fitness_exercises
  add column language text not null default 'en' check (language in ('en', 'lg', 'sw')),
  add column english_captions boolean not null default false,
  add constraint fitness_exercises_shown_has_captions check (not is_shown or language = 'en' or english_captions);
alter table public.fitness_tests
  add column language text not null default 'en' check (language in ('en', 'lg', 'sw')),
  add column english_captions boolean not null default false,
  add constraint fitness_tests_shown_has_captions check (not is_shown or language = 'en' or english_captions);
alter table public.fitness_programmes
  add column language text not null default 'en' check (language in ('en', 'lg', 'sw'));
-- Administrators may write only the named columns of a programme (piece F6).
grant insert (language), update (language) on public.fitness_programmes to authenticated;

drop index public.fitness_exercises_name_idx;
create unique index fitness_exercises_name_idx on public.fitness_exercises (lower(btrim(name)), language);
drop index public.fitness_tests_name_idx;
create unique index fitness_tests_name_idx on public.fitness_tests (lower(btrim(name)), language);
drop index public.fitness_programmes_name_idx;
create unique index fitness_programmes_name_idx on public.fitness_programmes (lower(btrim(name)), language);

-- A changed language has to be checked again, like every other change.
create or replace function private.check_fitness_programme()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (new.name, new.summary, new.picture, new.level, new.goal, new.audience, new.language, new.plan)
       is distinct from (old.name, old.summary, old.picture, old.level, old.goal, old.audience, old.language, old.plan) then
    new.status := 'draft';
    new.is_shown := false;
    new.changed_by := private.app_uid();
    new.checked_by := null;
    new.checked_by_name := null;
    new.checked_at := null;
  end if;
  if new.is_shown and not old.is_shown and not private.fitness_programme_complete(new.summary, new.plan) then
    raise exception 'This programme is not complete yet.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger fitness_exercises_recheck on public.fitness_exercises;
create trigger fitness_exercises_recheck after update on public.fitness_exercises
  for each row when ((old.name, old.youtube_id, old.steps, old.safety_tips, old.level, old.body_part, old.equipment, old.equipment_note, old.language)
    is distinct from (new.name, new.youtube_id, new.steps, new.safety_tips, new.level, new.body_part, new.equipment, new.equipment_note, new.language))
  execute function private.recheck_fitness_programmes();

-- The two lists get one more column, so they are made again, with the same rights as before.
drop function public.fitness_programme_list();
create function public.fitness_programme_list()
returns table (id uuid, name text, summary text, picture text, youtube_id text, level text, goal text, audience text,
               equipment text, weeks integer, training_days integer, language text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.summary, p.picture,
         -- Without an own picture, the card shows the one of the first exercise.
         case when p.picture is null then (
           select e.youtube_id
             from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n),
                  jsonb_array_elements(d.v -> 'items') with ordinality i(v, n), public.fitness_exercises e
            where e.id = (i.v ->> 'exercise')::uuid
            order by w.n, d.n, i.n limit 1) end,
         p.level, p.goal, p.audience,
         -- What the whole programme needs: a field, else simple equipment, else nothing.
         (select case when bool_or(e.equipment = 'field') then 'field' when bool_or(e.equipment = 'simple') then 'simple' else 'none' end
            from public.fitness_programme_exercises l join public.fitness_exercises e on e.id = l.exercise_id
           where l.programme_id = p.id),
         jsonb_array_length(p.plan),
         (select count(*)::integer from jsonb_array_elements(p.plan) w, jsonb_array_elements(w.value -> 'days') d where not (d.value -> 'rest')::boolean),
         p.language
    from public.fitness_programmes p
   where p.is_shown and p.status = 'approved' and (select private.can_see_fitness())
   order by p.name
   limit 300;
$$;
drop function public.fitness_test_list();
create function public.fitness_test_list()
returns table (id uuid, name text, youtube_id text, steps text[], safety_tips text[], measure text, time_limit integer,
               equipment text, equipment_note text, language text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.youtube_id, t.steps, t.safety_tips, t.measure, t.time_limit, t.equipment, t.equipment_note, t.language
    from public.fitness_tests t
   where t.is_shown and (select private.can_see_fitness())
   order by t.name
   limit 100;
$$;
revoke all on function public.fitness_programme_list(), public.fitness_test_list() from public, anon, authenticated;
grant execute on function public.fitness_programme_list(), public.fitness_test_list() to anon, authenticated;

create or replace function public.fitness_programme_page(p_id uuid, p_visitor boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p public.fitness_programmes;
  v_full boolean := auth.uid() is not null and not coalesce(p_visitor, false);
  v_day jsonb;
begin
  if not private.can_see_fitness() then return null; end if;
  select * into p from public.fitness_programmes where id = p_id and is_shown and status = 'approved';
  if p.id is null then return null; end if;
  select d.v into v_day
    from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
   where not (d.v -> 'rest')::boolean order by w.n, d.n limit 1;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'summary', p.summary, 'picture', p.picture, 'level', p.level, 'goal', p.goal, 'audience', p.audience, 'language', p.language,
    'checked_by', p.checked_by_name, 'checked_at', p.checked_at, 'plan', p.plan, 'full', v_full, 'open_day', v_day ->> 'id',
    'exercises', (
      select jsonb_object_agg(e.id, jsonb_build_object('name', e.name, 'equipment', e.equipment, 'equipment_note', e.equipment_note, 'language', e.language)
               || case when v_full or exists (select 1 from jsonb_array_elements(v_day -> 'items') i where i.value ->> 'exercise' = e.id::text)
                       then jsonb_build_object('youtube_id', e.youtube_id, 'picture', e.picture, 'steps', e.steps, 'safety_tips', e.safety_tips)
                       else '{}'::jsonb end)
        from public.fitness_programme_exercises l join public.fitness_exercises e on e.id = l.exercise_id
       where l.programme_id = p.id));
end;
$$;
