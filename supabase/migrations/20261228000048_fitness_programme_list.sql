-- =====================================================================
-- Sportech Fitness, piece F7: the list of programmes on the Fitness page.
--
-- Gives only what a card needs, only of programmes that are approved and shown. Who may see the public
-- side of Fitness is decided in one place, private.can_see_fitness(): administrators until piece F17.

create or replace function private.can_see_fitness()
returns boolean language sql stable set search_path = ''
as $$ select private.is_fitness_admin(); $$;

create or replace function public.fitness_programme_list()
returns table (id uuid, name text, summary text, picture text, youtube_id text, level text, goal text, audience text,
               equipment text, weeks integer, training_days integer)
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
         (select count(*)::integer from jsonb_array_elements(p.plan) w, jsonb_array_elements(w.value -> 'days') d where not (d.value -> 'rest')::boolean)
    from public.fitness_programmes p
   where p.is_shown and p.status = 'approved' and (select private.can_see_fitness())
   order by p.name
   limit 300;
$$;

revoke all on function public.fitness_programme_list() from public, anon, authenticated;
grant execute on function public.fitness_programme_list() to anon, authenticated;
grant execute on function private.can_see_fitness() to anon, authenticated, service_role;
