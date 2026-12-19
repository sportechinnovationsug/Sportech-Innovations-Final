-- =====================================================================
-- Protect paid lesson content in the database (task 4.1b)
-- ---------------------------------------------------------------------
-- Before: every lesson row (including the full lesson content, videos,
-- books and quizzes) and every published learning material was readable
-- by anyone; only the screens hid paid units.
-- Now:
--   * the full lesson row is readable only by
--       - Education admins of that academy and its educators,
--       - anyone, for a free course,
--       - learners with an active enrolment (for a part-paid enrolment,
--         only the units they paid for);
--   * draft lessons are visible to staff only;
--   * everyone else gets the course outline through
--     public.get_course_lessons(): titles, order, durations and unit fees
--     stay visible, but the lesson content is removed (lists are replaced
--     by empty items so the "3 videos" style counts still show);
--   * published learning materials of a course follow the same rule.
-- =====================================================================

-- Education staff for the course's academy.
create or replace function private.is_course_staff(p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_course_id is not null and (
    (private.is_education_admin()
       and private.admin_has_education_service(private.course_service_id(p_course_id)))
    or private.educator_has_service(private.course_service_id(p_course_id))
  );
$$;

-- May the current user read the content of this course (and, when given,
-- this unit)? Staff are covered separately by private.is_course_staff().
create or replace function private.can_read_course_content(p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_course_id is not null and (
    private.course_is_free(p_course_id)
    or exists (
      select 1 from public.enrolments e
      where e.user_id = private.app_uid()
        and e.course_id = p_course_id
        and e.status = 'active'
        and (
          e.access_scope is distinct from 'partial_units'
          or p_lesson_id is null
          or (jsonb_typeof(e.paid_unit_ids) = 'array' and e.paid_unit_ids ? p_lesson_id)
        )
    )
  );
$$;

-- Replace a list's items: keep only id and title (topics), or empty items.
create or replace function private.mask_lesson_list(p_list jsonb, p_keep_titles boolean)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_list is null or jsonb_typeof(p_list) <> 'array' then p_list
    else coalesce((
      select jsonb_agg(
        case when p_keep_titles and jsonb_typeof(item) = 'object'
          then jsonb_strip_nulls(jsonb_build_object('id', item -> 'id', 'title', item -> 'title'))
          else '{}'::jsonb
        end)
      from jsonb_array_elements(p_list) as item
    ), '[]'::jsonb)
  end;
$$;

drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons for select
  using (
    private.is_course_staff(course_id)
    or (publication_status is distinct from 'draft'
        and private.can_read_course_content(course_id, id))
  );

-- Course outline for everyone, full content where the user may read it.
create or replace function public.get_course_lessons(p_course_id text)
returns setof public.lessons
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.lessons;
  staff boolean := private.is_course_staff(p_course_id);
begin
  for r in
    select * from public.lessons l
    where l.course_id = p_course_id
      and (staff or l.publication_status is distinct from 'draft')
    order by l.sort_order nulls last, l.id
  loop
    if not staff and not private.can_read_course_content(p_course_id, r.id) then
      r.content := '';
      r.reading_material := null;
      r.topics := private.mask_lesson_list(r.topics, true);
      r.videos := private.mask_lesson_list(r.videos, false);
      r.resources := private.mask_lesson_list(r.resources, false);
      r.links := private.mask_lesson_list(r.links, false);
      r.books := private.mask_lesson_list(r.books, false);
      r.exercises := private.mask_lesson_list(r.exercises, false);
      r.quiz_questions := private.mask_lesson_list(r.quiz_questions, false);
    end if;
    return next r;
  end loop;
end;
$$;

revoke all on function public.get_course_lessons(text) from public;
grant execute on function public.get_course_lessons(text) to anon, authenticated;

drop policy if exists learning_materials_select on public.learning_materials;
create policy learning_materials_select on public.learning_materials for select
  using (
    (publication_status = 'published'
      and (course_id is null
           or private.is_course_staff(course_id)
           or private.can_read_course_content(course_id, lesson_id)))
    or (select private.is_education_admin())
    or ((select private.is_educator())
        and (submitted_by_id = (select private.app_uid()) or private.educator_has_service(service_id)))
  );
