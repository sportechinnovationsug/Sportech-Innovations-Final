-- A learner pays for a whole module. Everything in that module is open to them,
-- also a sub-module that is added to it after they paid.
-- Only the partial_units rule changes; free courses, trials and whole-course enrolments stay as they are.
create or replace function private.can_read_course_content(p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.course_open(p_course_id) and (
    private.course_is_free(p_course_id)
    or private.trial_course_open(p_course_id)
    or exists (
      select 1 from public.enrolments e
      where e.user_id = private.app_uid()
        and e.course_id = p_course_id
        and e.status = 'active'
        and (
          e.access_scope is distinct from 'partial_units'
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
