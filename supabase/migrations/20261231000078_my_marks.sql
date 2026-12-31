-- The page "My marks" (grading, step 5): the marks of the signed-in learner in one course, with what is still missing in every module.
-- It reads the same sums as the transcript (private.course_results). Only marks that are approved are in them.

create or replace function public.my_marks(p_course_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me text := private.app_uid();
  r jsonb;
  scheme text;
begin
  if me is null or not private.is_signed_in() or not private.is_not_suspended() or not private.has_active_enrolment(p_course_id) then return null; end if;
  select c.grading_scheme into scheme from public.courses c where c.id = p_course_id;
  r := private.course_results(me, p_course_id);

  return jsonb_strip_nulls(jsonb_build_object('scheme', scheme, 'percent', r -> 'percent', 'gpa', r -> 'gpa', 'marked', r -> 'marked', 'terms', r -> 'terms',
    'standing', case when (r ->> 'gpa')::numeric >= 2 then private.standing_for((r ->> 'gpa')::numeric) end)) || jsonb_build_object('modules', (
    with modules as (
      -- The same numbers as in private.course_results.
      select m.v ->> 'id' as id, row_number() over (
        order by coalesce(substring(m.v ->> 'year' from '\d+')::int, 99), m.v ->> 'year',
                 coalesce(substring(m.v ->> 'semester' from '\d+')::int, 99), m.v ->> 'semester', m.ord) as n
      from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) with ordinality m(v, ord)
      where c.id = p_course_id
    ), lines as (
      select x.v, x.ord, m.id, case when m.id is null then 'average' when private.has_three_parts(p_course_id, m.id) then 'parts' when scheme = 'full' then private.module_marking(p_course_id, m.id) else 'average' end as marking,
             (m.id is null or private.can_read_material(p_course_id, null, m.id)) as is_mine
      from jsonb_array_elements(r -> 'modules') with ordinality x(v, ord) left join modules m on m.n::text = x.v ->> 'number'
    ), tasks as (
      -- Of the projects of a module only one is handed in, so they are one task.
      select l.id as module_id, private.counts_as(t.type, t.module_id, t.is_gradable) as part,
             case when t.type = 'project' and t.module_id is not null then 'project' else t.id end as task,
             bool_or(s.status = 'pending' or s.grade_approval_status = 'pending_approval') as waits,
             bool_or(s.status = 'revision_requested') as again, bool_or(s.id is not null) as handed_in
      from lines l
      join public.learning_materials t on t.course_id = p_course_id and t.publication_status = 'published' and (t.approval_status is null or t.approval_status = 'approved')
        and (t.module_id = l.id or t.lesson_id in (select p.id from public.lessons p where p.course_id = p_course_id and p.module_id = l.id and p.publication_status is distinct from 'draft'))
      left join public.submissions s on s.material_id = t.id and s.user_id = me
      where l.id is not null and l.is_mine and private.counts_as(t.type, t.module_id, t.is_gradable) is not null
      group by 1, 2, 3
    ), exercises as (
      select l.id as module_id, count(*) as n
      from lines l join public.lessons p on p.course_id = p_course_id and p.module_id = l.id and p.publication_status is distinct from 'draft',
           jsonb_array_elements(case when jsonb_typeof(p.exercises) = 'array' then p.exercises else '[]'::jsonb end) e
      where l.is_mine and l.marking = 'parts' and not exists (select 1 from public.progress g where g.user_id = me and g.course_id = p_course_id and g.lesson_id = p.id
        and jsonb_typeof(g.completed_material_ids) = 'array' and g.completed_material_ids ? (p.id || ':ex:' || (e ->> 'id')))
      group by 1
    ), full_lines as (
      select l.*, (select count(*) from tasks t where t.module_id = l.id) as tasks,
        (select count(*) from tasks t where t.module_id = l.id and t.waits)
          + (select count(*) from private.final_papers f where l.marking = 'parts' and f.user_id = me and f.course_id = p_course_id and f.module_id = l.id and f.state in ('handed_in', 'marked')) as waits,
        (select count(*) from tasks t where t.module_id = l.id and t.again and not coalesce(t.waits, false)) as again,
        coalesce((select jsonb_object_agg(k.part, k.n) from (
          select t.part, count(*) as n from tasks t where t.module_id = l.id and not t.handed_in group by 1
          union all select 'exercise', x.n from exercises x where x.module_id = l.id) k), '{}'::jsonb) as todo
      from lines l
    )
    select coalesce(jsonb_agg(jsonb_strip_nulls((l.v - 'parts' - 'coursework' - 'project' - 'final') || jsonb_build_object('id', l.id, 'marking', l.marking, 'waits', l.waits, 'again', l.again, 'todo', l.todo,
      -- A course with the plain average has no result of a module before all its work is marked.
      'state', case when not l.is_mine then 'closed'
                    when l.v ? 'percent' and (l.marking = 'parts' or l.id is null or (l.todo = '{}' and l.waits = 0 and l.again = 0)) then case when (l.v ->> 'percent')::numeric >= 50 then 'passed' else 'retake' end
                    when l.tasks = 0 and not l.v ? 'percent' then 'empty' else 'going' end,
      'marks', case when l.marking = 'parts' and l.is_mine then private.module_marks(me, p_course_id, l.id) - 'isReady' - 'waits' end,
      'finalReady', case when l.marking = 'parts' and l.is_mine then private.final_ready(p_course_id, l.id) end,
      'finalBlock', case when l.marking = 'parts' and l.is_mine and private.final_ready(p_course_id, l.id) then private.final_block(me, p_course_id, l.id) end)) order by l.ord), '[]'::jsonb)
    from full_lines l));
end;
$$;
revoke all on function public.my_marks(text) from public, anon;
grant execute on function public.my_marks(text) to authenticated;
