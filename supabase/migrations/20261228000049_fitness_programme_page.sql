-- =====================================================================
-- Sportech Fitness, piece F8: one programme with its whole plan.
--
-- Without an account, the videos, steps and safety tips of the first training day are given; of the
-- other exercises only the name. With an account, everything. The locked parts never leave the server.
-- p_visitor: show it as a visitor sees it (administrators use this to look at the page).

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
    'id', p.id, 'name', p.name, 'summary', p.summary, 'picture', p.picture, 'level', p.level, 'goal', p.goal, 'audience', p.audience,
    'checked_by', p.checked_by_name, 'checked_at', p.checked_at, 'plan', p.plan, 'full', v_full, 'open_day', v_day ->> 'id',
    'exercises', (
      select jsonb_object_agg(e.id, jsonb_build_object('name', e.name, 'equipment', e.equipment, 'equipment_note', e.equipment_note)
               || case when v_full or exists (select 1 from jsonb_array_elements(v_day -> 'items') i where i.value ->> 'exercise' = e.id::text)
                       then jsonb_build_object('youtube_id', e.youtube_id, 'picture', e.picture, 'steps', e.steps, 'safety_tips', e.safety_tips)
                       else '{}'::jsonb end)
        from public.fitness_programme_exercises l join public.fitness_exercises e on e.id = l.exercise_id
       where l.programme_id = p.id));
end;
$$;

revoke all on function public.fitness_programme_page(uuid, boolean) from public, anon, authenticated;
grant execute on function public.fitness_programme_page(uuid, boolean) to anon, authenticated;
