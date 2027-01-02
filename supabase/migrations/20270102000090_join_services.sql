-- Joining a service (owner's decision, 2 Jan 2027): everybody may look, and a person becomes a member of a service or an
-- academy with the first thing they do there. What is inside a free course opens after enrolling, as the course page says.

-- As before, only the line about free courses is new: it asks for an enrolment.
create or replace function private.can_read_course_content(p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.course_open(p_course_id) and (
    private.trial_course_open(p_course_id)
    or exists (
      select 1 from public.enrolments e
      where e.user_id = private.app_uid()
        and e.course_id = p_course_id
        and (e.status = 'active' or (e.status = 'completed' and private.course_is_free(p_course_id)))
        and (
          e.access_scope is distinct from 'partial_units'
          or private.course_is_free(p_course_id)
          or p_lesson_id is null
          or (jsonb_typeof(e.paid_unit_ids) = 'array' and (
            e.paid_unit_ids ? p_lesson_id
            or exists (
              select 1
              from public.lessons wanted
              join public.lessons paid on paid.course_id = wanted.course_id and paid.module_id = wanted.module_id
              where wanted.course_id = p_course_id
                and wanted.id = p_lesson_id
                and e.paid_unit_ids ? paid.id
            )
          ))
        )
    )
  );
$$;

-- The outline of a free course stays open to everybody.
do $patch$
declare
  f text := pg_get_functiondef('public.get_course_lessons(text)'::regprocedure);
  a text := 'staff or private.is_education_admin() or private.is_educator();';
begin
  if (length(f) - length(replace(f, a, ''))) <> length(a) then raise exception 'get_course_lessons is not as expected'; end if;
  execute replace(f, a, 'staff or private.is_education_admin() or private.is_educator() or private.course_is_free(p_course_id);');
end $patch$;

-- The first course, order or training makes the person a member, whatever way it came. Arguments of the trigger: the
-- service, and the column that holds the person (app_uid in text, or the id of the sign-in).
create or replace function private.join_service()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  v_who text := n ->> tg_argv[1];
  v_service text := tg_argv[0];
  v_academy text := case when tg_argv[0] = 'sportech-education' then nullif(n ->> 'service_id', '') end;
begin
  if v_service = 'sportech-education' and n ->> 'status' = 'cancelled' then return null; end if;
  update public.profiles p set
    registered_platforms = case when v_service = any (p.registered_platforms) then p.registered_platforms else array_append(p.registered_platforms, v_service) end,
    registered_services = case when v_academy is null or v_academy = any (p.registered_services) then p.registered_services else array_append(p.registered_services, v_academy) end
  where (p.app_uid = v_who or p.id::text = v_who) and p.role = 'learner'
    and (not coalesce(v_service = any (p.registered_platforms), false) or (v_academy is not null and not coalesce(v_academy = any (p.registered_services), false)));
  return null;
exception when others then
  raise warning 'join_service: %', sqlerrm; -- The order or the course counts more than the list of services.
  return null;
end $$;
revoke all on function private.join_service() from public, anon, authenticated;
create trigger enrolments_join after insert on public.enrolments for each row execute function private.join_service('sportech-education', 'user_id');
create trigger orders_join after insert on public.orders for each row execute function private.join_service('sportech-shop', 'customer_id');
create trigger fitness_health_checks_join after insert on public.fitness_health_checks for each row execute function private.join_service('sportech-fitness', 'user_id');
create trigger fitness_access_join after insert on public.fitness_access for each row execute function private.join_service('sportech-fitness', 'user_id');

-- People who are in a course already.
update public.profiles p set
  registered_platforms = (select array_agg(distinct x) from unnest(coalesce(p.registered_platforms, '{}') || 'sportech-education'::text) x),
  registered_services = (select array_agg(distinct x) from unnest(coalesce(p.registered_services, '{}') || array(select e.service_id from public.enrolments e where e.user_id = p.app_uid and e.status <> 'cancelled' and e.service_id is not null)) x)
where p.role = 'learner' and exists (select 1 from public.enrolments e where e.user_id = p.app_uid and e.status <> 'cancelled')
  and not coalesce('sportech-education' = any (p.registered_platforms), false);
