-- What a paid course contains is shown step by step (owner's wish, 31 Dec 2026):
--   * nobody sees the names of the parts before they are enrolled;
--   * a learner who pays module by module sees the modules they have and the next one, by name;
--   * free courses, whole-course learners, free trials and staff see everything, as before.
-- A hidden part keeps only what the app needs to count the parts and to work out a price.

-- The next module of a learner who pays module by module: the first one in the order of the course that is not open yet.
-- The order is the same as in the app (academicStructure.ts): year, semester, place; parts in no module come last in their semester.
create function private.next_module_lessons(p_course_id text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select * from public.courses x where x.id = p_course_id
      and exists (select 1 from public.enrolments e
        where e.user_id = private.app_uid() and e.course_id = x.id and e.status = 'active' and e.access_scope = 'partial_units')
  ), m as (
    select x ->> 'id' as id, btrim(x ->> 'year') as y, btrim(x ->> 'semester') as s, n
      from c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) with ordinality t(x, n)
  ), part as (
    select l.id, l.sort_order,
           coalesce('m:' || m.id, 'l:' || l.id) as module_key,
           m.n as place,
           coalesce(m.y, nullif(btrim(l.year), ''), nullif(btrim(c.year), ''), 'Year 1') as y,
           coalesce(m.s, nullif(btrim(l.semester), ''), nullif(btrim(c.semester), ''), 'Semester 1') as s,
           private.can_read_course_content(p_course_id, l.id) as is_open
      from c
      join public.lessons l on l.course_id = c.id and l.publication_status is distinct from 'draft'
      left join m on m.id = l.module_id
  )
  select coalesce((
    select array_agg(id) from part group by module_key, y, s, place
    having not bool_and(is_open)
    order by coalesce(substring(y from '[0-9]{1,6}')::integer, 999), y,
             coalesce(substring(s from '[0-9]{1,6}')::integer, 999), s,
             place nulls last, min(sort_order) nulls last, min(id)
    limit 1), '{}'::text[]);
$$;
revoke all on function private.next_module_lessons(text) from public, anon, authenticated;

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
  -- Administrators and educators of another academy still see the outline, without the lessons.
  sees_outline boolean := staff or private.is_education_admin() or private.is_educator();
  next_ids text[];
begin
  if not staff and not private.course_open(p_course_id) then return; end if;
  if not sees_outline then next_ids := private.next_module_lessons(p_course_id); end if;
  for r in
    select * from public.lessons l
    where l.course_id = p_course_id
      and (staff or l.publication_status is distinct from 'draft')
    order by l.sort_order nulls last, l.id
  loop
    if not staff and not private.can_read_course_content(p_course_id, r.id) then
      if sees_outline or r.id = any (next_ids) then
        r.content := '';
        r.reading_material := null;
        r.topics := private.mask_lesson_list(r.topics, true);
        r.videos := private.mask_lesson_list(r.videos, false);
        r.resources := private.mask_lesson_list(r.resources, false);
        r.links := private.mask_lesson_list(r.links, false);
        r.books := private.mask_lesson_list(r.books, false);
        r.exercises := private.mask_lesson_list(r.exercises, false);
        r.quiz_questions := private.mask_lesson_list(r.quiz_questions, false);
      else
        -- Only these columns leave the database. A column that is added later stays hidden too.
        r := jsonb_populate_record(null::public.lessons, jsonb_build_object(
          'id', r.id, 'course_id', r.course_id, 'module_id', r.module_id, 'sort_order', r.sort_order,
          'year', r.year, 'semester', r.semester, 'fee_percentage', r.fee_percentage,
          'publication_status', r.publication_status, 'content_type', r.content_type,
          'title', '', 'content', '', 'estimated_duration', ''));
      end if;
    end if;
    return next r;
  end loop;
end;
$$;
