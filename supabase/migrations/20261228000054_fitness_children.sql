-- =====================================================================
-- Sportech Fitness, piece F14: under 18.
--
-- The parent answers the health questions for the child, under My children. As for adults, no answer is
-- kept: only the date, in the child's own row of fitness_health_checks. A child cannot finish the
-- questions itself (finish_fitness_health, piece F9), and without the date no training or test result is
-- saved (pieces F10 and F12), so taking the date away stops Fitness for the child.
-- The parent sees how many trainings are finished and when the last one was; never the test results.

-- The account of a child of the signed-in parent, while the permission is valid; otherwise nothing.
create or replace function private.my_child_account(p_id text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
    from public.parent_requests r
    join auth.users u on u.id = r.child_user_id or (r.child_user_id is null and lower(u.email) = r.child_email)
   where r.id = p_id and r.parent_user_id = auth.uid() and private.adult_email(auth.uid()) is not null
     and (private.child_consent(u.id)).id = r.id
   limit 1;
$$;
revoke all on function private.my_child_account(text) from public, anon, authenticated;

create or replace function public.my_children_fitness()
returns table (id text, health_date timestamptz, trainings integer, last_training timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, private.fitness_health_date(c.child), t.n, t.latest
    from (select r.id, private.my_child_account(r.id) as child from public.parent_requests r
           where r.parent_user_id = auth.uid() and r.status = 'approved') c
    cross join lateral (select count(*)::integer as n, max(f.finished_at) as latest from public.fitness_trainings f where f.user_id = c.child) t
   where c.child is not null and private.can_see_fitness();
$$;

create or replace function public.finish_child_fitness_health(p_id text, p_version integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child uuid := private.my_child_account(p_id);
begin
  if v_child is null or not private.can_see_fitness() then perform private.deny('Only the parent or guardian can answer these questions.'); end if;
  if p_version is distinct from private.fitness_health_version() then
    raise exception 'The questions changed. Please reload the page.' using errcode = '55000';
  end if;
  insert into public.fitness_health_checks (user_id, version) values (v_child, p_version)
    on conflict (user_id) do update set version = excluded.version, finished_at = now();
  update public.parent_requests r
     set consent_log = r.consent_log || private.consent_entry('fitness allowed', now(), r.consent_version, r.allow_chat)
   where r.id = p_id;
end;
$$;

-- Always possible for the parent, also if Fitness is closed again one day.
create or replace function public.stop_child_fitness(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child uuid := private.my_child_account(p_id);
begin
  if v_child is null then perform private.deny('Only the parent or guardian can do this.'); end if;
  delete from public.fitness_health_checks h where h.user_id = v_child;
  if found then
    update public.parent_requests r
       set consent_log = r.consent_log || private.consent_entry('fitness stopped', now(), r.consent_version, r.allow_chat)
     where r.id = p_id;
  end if;
end;
$$;

revoke all on function public.my_children_fitness(), public.finish_child_fitness_health(text, integer), public.stop_child_fitness(text)
  from public, anon, authenticated;
grant execute on function public.my_children_fitness(), public.finish_child_fitness_health(text, integer), public.stop_child_fitness(text) to authenticated;
