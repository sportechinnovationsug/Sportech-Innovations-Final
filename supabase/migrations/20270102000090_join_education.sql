-- Joining Sportech Education (owner's decision, 2 Jan 2027): everybody may look at the courses, and a person becomes a
-- member of Education with the first course. What is inside a free course opens after enrolling, as the course page says.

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

-- A course makes the person a member, also when an administrator or a payment opened it.
create or replace function private.join_education()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' then return null; end if;
  update public.profiles p set
    registered_platforms = case when 'sportech-education' = any (p.registered_platforms) then p.registered_platforms else array_append(p.registered_platforms, 'sportech-education') end,
    registered_services = case when new.service_id is null or new.service_id = any (p.registered_services) then p.registered_services else array_append(p.registered_services, new.service_id) end
  where p.app_uid = new.user_id and p.role = 'learner'
    and (not coalesce('sportech-education' = any (p.registered_platforms), false) or (new.service_id is not null and not coalesce(new.service_id = any (p.registered_services), false)));
  return null;
exception when others then
  raise warning 'join_education: %', sqlerrm; -- The enrolment counts more than the list of services.
  return null;
end $$;
revoke all on function private.join_education() from public, anon, authenticated;
create trigger enrolments_join_education after insert on public.enrolments for each row execute function private.join_education();

-- People who are in a course already.
update public.profiles p set
  registered_platforms = (select array_agg(distinct x) from unnest(coalesce(p.registered_platforms, '{}') || 'sportech-education'::text) x),
  registered_services = (select array_agg(distinct x) from unnest(coalesce(p.registered_services, '{}') || array(select e.service_id from public.enrolments e where e.user_id = p.app_uid and e.status <> 'cancelled' and e.service_id is not null)) x)
where p.role = 'learner' and exists (select 1 from public.enrolments e where e.user_id = p.app_uid and e.status <> 'cancelled')
  and not coalesce('sportech-education' = any (p.registered_platforms), false);
