-- =====================================================================
-- Sportech Fitness, piece F17a: what an administrator needs for the refund rule.
--
-- The rule: a full refund within 7 days of paying, when no more than 2 training days were finished
-- after the free one. This list gives, for each paid programme, how many different training days the
-- person finished since it opened. The free first day does not count. Nothing else about a person's
-- training is shown to administrators.

create or replace function public.fitness_access_use()
returns table (access_id uuid, payment_id text, opened_at timestamptz, training_days integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.payment_id, a.created_at,
         (select count(distinct t.day_id)::integer
            from public.fitness_trainings t
           where t.user_id = a.user_id and t.programme_id = a.programme_id and t.finished_at >= a.created_at
             and t.day_id is distinct from (
               select d.v ->> 'id'
                 from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
                where not (d.v -> 'rest')::boolean order by w.n, d.n limit 1))
    from public.fitness_access a
    join public.fitness_programmes p on p.id = a.programme_id
   where (select private.is_fitness_admin()) and a.source <> 'before'
   order by a.created_at desc
   limit 2000;
$$;
revoke all on function public.fitness_access_use() from public, anon, authenticated;
grant execute on function public.fitness_access_use() to authenticated;
