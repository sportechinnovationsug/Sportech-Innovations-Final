-- Grading (owner's plan, 31 Dec 2026): the letters A+ to D, points out of 5, a CGPA in which longer modules count more, and the class
-- of the award. A course with grading_scheme 'full' marks every module out of 100: coursework 20, project 20, final assessment 60.
-- Below 50 the module is retaken. Other courses keep the plain average of their marked work, with the new letters.

alter table public.courses add column grading_scheme text not null default 'average' check (grading_scheme in ('average', 'full'));

create or replace function private.grade_letter_for(p_pct numeric)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_pct is null then null
    when round(p_pct) >= 90 then 'A+'
    when round(p_pct) >= 80 then 'A'
    when round(p_pct) >= 75 then 'B+'
    when round(p_pct) >= 70 then 'B'
    when round(p_pct) >= 65 then 'C+'
    when round(p_pct) >= 60 then 'C'
    when round(p_pct) >= 50 then 'D'
    else 'F'
  end;
$$;

create or replace function private.grade_point_for(p_pct numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case private.grade_letter_for(p_pct)
    when 'A+' then 5.0 when 'A' then 5.0 when 'B+' then 4.5 when 'B' then 4.0
    when 'C+' then 3.5 when 'C' then 3.0 when 'D' then 2.0 when 'F' then 0.0 else null
  end;
$$;

-- The class of the award.
create or replace function private.standing_for(p_gpa numeric)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_gpa is null then 'Completed'
    when p_gpa >= 4.40 then 'First Class (Distinction)'
    when p_gpa >= 3.60 then 'Second Class, Upper Division (Credit)'
    when p_gpa >= 2.80 then 'Second Class, Lower Division (Credit)'
    when p_gpa >= 2.00 then 'Pass'
    else 'Completed'
  end;
$$;

-- What a task counts for in its module: 'quiz', 'assignment', 'project' or 'final'.
create or replace function private.counts_as(p_type text, p_module_id text, p_gradable boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_type = 'project' then 'project'
    when p_module_id is not null and p_type in ('quiz', 'test', 'question') then 'final'
    when p_type in ('quiz', 'test') then 'quiz'
    when p_type in ('assignment', 'question') or p_gradable then 'assignment'
  end;
$$;

-- The marks of a learner in one module, out of 100. 'percent' is there when the final assessment is marked and nothing waits for marking.
create or replace function private.module_marks(p_user_id text, p_course_id text, p_module_id text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with parts as (
    select l.id, l.exercises from public.lessons l
    where l.course_id = p_course_id and l.module_id = p_module_id and l.publication_status is distinct from 'draft'
  ), tasks as (
    select m.lesson_id, m.topic_id, private.counts_as(m.type, m.module_id, m.is_gradable) as part, coalesce(nullif(m.total_points, 0), 100) as weight, s.pct, s.waits
    from public.learning_materials m
    -- The better result counts.
    left join lateral (
      select max(greatest(0, least(100, x.score / x.max_score * 100))) filter (where x.status = 'graded' and x.max_score > 0
                 and (x.grade_approval_status is null or x.grade_approval_status = 'approved')) as pct,
             bool_or(x.status = 'pending' or x.grade_approval_status = 'pending_approval') as waits
      from public.submissions x where x.material_id = m.id and x.user_id = p_user_id
    ) s on true
    where m.course_id = p_course_id and m.publication_status = 'published' and (m.approval_status is null or m.approval_status = 'approved')
      and (m.module_id = p_module_id or m.lesson_id in (select id from parts))
  ), exercises as (
    -- The learner ticks an exercise. It counts when the quiz of the same topic has at least half of the marks.
    select exists (select 1 from public.progress p where p.user_id = p_user_id and p.course_id = p_course_id and p.lesson_id = l.id
                     and jsonb_typeof(p.completed_material_ids) = 'array' and p.completed_material_ids ? (l.id || ':ex:' || (e.v ->> 'id')))
           and coalesce((select bool_and(coalesce(t.pct, 0) >= 50) from tasks t
                         where t.part = 'quiz' and t.lesson_id = l.id and t.topic_id = e.v ->> 'topicId'), true) as counts
    from parts l, jsonb_array_elements(case when jsonb_typeof(l.exercises) = 'array' then l.exercises else '[]'::jsonb end) e(v)
  ), kinds as (
    select 'quiz' as part, 8 as share, count(*) as n, avg(coalesce(pct, 0)) as pct from tasks where part = 'quiz'
    union all select 'assignment', 8, count(*), avg(coalesce(pct, 0)) from tasks where part = 'assignment'
    union all select 'exercise', 4, count(*), avg(case when counts then 100 else 0 end) from exercises
  ), coursework as (
    -- 8, 8 and 4 of the 20 marks. A module without one of the three shares the 20 among the others.
    select jsonb_object_agg(part, jsonb_build_object('marks', round(share * pct / 100 * 20 / total, 1), 'of', round(share * 20.0 / total, 1))) as lines,
           sum(share * pct / 100 * 20 / total) as marks
    from (select *, sum(share) over () as total from kinds where n > 0) k
  ), rest as (
    select count(*) filter (where part = 'project') as projects, max(pct) filter (where part = 'project') / 100 * 20 as project,
           count(*) filter (where part = 'final') as finals, count(pct) filter (where part = 'final') as finals_marked,
           sum(pct * weight) filter (where part = 'final') / nullif(sum(weight) filter (where part = 'final'), 0) / 100 * 60 as final,
           coalesce(bool_or(waits), false) as waits
    from tasks
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'lines', c.lines, 'coursework', round(c.marks, 1), 'project', round(r.project, 1),
    'final', case when r.finals > 0 and r.finals_marked = r.finals then round(r.final, 1) end,
    'soFar', round(coalesce(c.marks, 0) + coalesce(r.project, 0), 1), 'needed', 16,
    'isReady', c.marks is not null and r.projects > 0 and r.finals > 0,
    'isOpen', coalesce(c.marks, 0) + coalesce(r.project, 0) >= 16,
    'waits', r.waits,
    'percent', case when c.marks is not null and r.projects > 0 and r.finals > 0 and r.finals_marked = r.finals and not r.waits
                    then round(c.marks + coalesce(r.project, 0) + r.final) end))
  from coursework c, rest r;
$$;

-- Is this module marked out of 100 in three parts? A project or training module (marking 'whole') carries its 100 marks on one piece of work.
create or replace function private.has_three_parts(p_course_id text, p_module_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
                 where c.id = p_course_id and c.grading_scheme = 'full' and m ->> 'id' = p_module_id and m ->> 'marking' is distinct from 'whole');
$$;

create or replace function private.module_percent(p_user_id text, p_course_id text, p_module_id text)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select case when private.has_three_parts(p_course_id, p_module_id) then (private.module_marks(p_user_id, p_course_id, p_module_id) ->> 'percent')::numeric else (
    select case when sum(s.max_score) > 0 then greatest(0, least(100, round(sum(coalesce(s.score, 0)) / sum(s.max_score) * 100))) end
    from public.submissions s
    join public.learning_materials m on m.id = s.material_id and m.course_id = p_course_id
    where s.user_id = p_user_id and s.course_id = p_course_id and s.status = 'graded' and s.max_score > 0
      and (s.grade_approval_status is null or s.grade_approval_status = 'approved')
      and (m.module_id = p_module_id
           or exists (select 1 from public.lessons l where l.course_id = p_course_id and l.id = m.lesson_id and l.module_id = p_module_id))) end;
$$;

-- As before, and: the hours of each module, its three parts, the GPA of each semester, and a CGPA in which every module counts by its hours.
create or replace function private.course_results(p_user_id text, p_course_id text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with modules as (
    select m.v ->> 'id' as id, m.v, row_number() over (
      order by coalesce(substring(m.v ->> 'year' from '\d+')::int, 99), m.v ->> 'year',
               coalesce(substring(m.v ->> 'semester' from '\d+')::int, 99), m.v ->> 'semester', m.ord) as n
    from public.courses c,
         jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) with ordinality m(v, ord)
    where c.id = p_course_id
  ), parts as (
    select l.id, l.title, l.year, l.semester, m.id as module_id,
           row_number() over (partition by m.id order by l.sort_order nulls last, l.id) as n,
           private.real_unit_score(p_user_id, p_course_id, l.id) as pct,
           -- Training is written in weeks. It counts like a project of 90 hours.
           coalesce(substring(lower(l.estimated_duration) from '(\d+(?:\.\d+)?)\s*hour')::numeric, case when l.estimated_duration ~* '\d\s*week' then 90 end) as hours
    from public.lessons l left join modules m on m.id = l.module_id
    where l.course_id = p_course_id and l.publication_status is distinct from 'draft'
  ), lines as (
    select 0 as grp, m.n, m.v ->> 'title' as title, nullif(btrim(coalesce(m.v ->> 'code', '')), '') as code,
           concat_ws(', ', nullif(btrim(coalesce(m.v ->> 'year', '')), ''), nullif(btrim(coalesce(m.v ->> 'semester', '')), '')) as term,
           private.module_percent(p_user_id, p_course_id, m.id) as pct,
           (select sum(p.hours) from parts p where p.module_id = m.id) as hours,
           case when private.has_three_parts(p_course_id, m.id) then private.module_marks(p_user_id, p_course_id, m.id) else '{}'::jsonb end as marks,
           case when (m.v ->> 'direct') = 'true' then '[]'::jsonb else (
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('number', m.n || '.' || p.n, 'title', p.title, 'percent', p.pct)) order by p.n)
             from parts p where p.module_id = m.id) end as parts
    from modules m where exists (select 1 from parts p where p.module_id = m.id)
    union all
    select 1, p.n, p.title, null, concat_ws(', ', nullif(btrim(coalesce(p.year, '')), ''), nullif(btrim(coalesce(p.semester, '')), '')), p.pct, p.hours, '{}'::jsonb, '[]'::jsonb
    from parts p where p.module_id is null
  ), numbered as (
    select l.*, case when grp = 0 then l.n else l.n + (select count(*) from modules) end as number, private.grade_point_for(l.pct) as points,
           -- When the hours of one module are not known, all count the same.
           case when bool_and(coalesce(l.hours, 0) > 0) over () then l.hours else 1 end as weight
    from lines l
  ), terms as (
    select term, min(grp * 1000 + n) as place, round(sum(points * weight) / sum(weight), 2) as gpa from numbered where points is not null and term <> '' group by term
  )
  select jsonb_build_object(
    'modules', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('number', number::text, 'title', title, 'code', code, 'term', nullif(term, ''),
      'hours', hours, 'coursework', marks -> 'coursework', 'project', marks -> 'project', 'final', marks -> 'final',
      'percent', pct, 'letter', coalesce(private.grade_letter_for(pct), 'P'), 'gradePoint', points, 'parts', parts)) order by grp, n), '[]'::jsonb),
    'terms', (select coalesce(jsonb_agg(jsonb_build_object('term', t.term, 'gpa', t.gpa) order by t.place), '[]'::jsonb) from terms t),
    'marked', count(pct),
    'percent', round(sum(pct * weight) / nullif(sum(weight) filter (where pct is not null), 0)),
    'gpa', round(sum(points * weight) / nullif(sum(weight) filter (where points is not null), 0), 2))
  from numbered;
$$;

-- In a course with full grading, every module must be marked and passed. Nothing when it is.
create or replace function private.not_passed(p_user_id text, p_course_id text, p_module_id text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  m record;
begin
  for m in
    select x.v ->> 'title' as title, private.module_percent(p_user_id, p_course_id, x.v ->> 'id') as pct
    from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) x(v)
    where c.id = p_course_id and c.grading_scheme = 'full' and (p_module_id is null or x.v ->> 'id' = p_module_id)
      and exists (select 1 from public.lessons l where l.course_id = c.id and l.module_id = x.v ->> 'id' and l.publication_status is distinct from 'draft')
  loop
    if m.pct is null then return format('The module %s is not fully marked yet.', m.title); end if;
    if m.pct < 50 then return format('You have %s%% in the module %s. You need 50%% to pass. Retake the module first.', m.pct, m.title); end if;
  end loop;
  return null;
end;
$$;

-- As before, and the module or the course must be passed.
create or replace function private.module_certificate_problem(p_user_id text, p_course_id text, p_module_id text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts integer;
  done integer;
  filled integer;
  tasks_done boolean;
begin
  if not exists (
    select 1 from public.enrolments e
    where e.user_id = p_user_id and e.course_id = p_course_id and e.status = 'active'
      and (e.access_scope is distinct from 'partial_units' or exists (
        select 1 from public.lessons l
        where l.course_id = p_course_id and l.module_id = p_module_id
          and jsonb_typeof(e.paid_unit_ids) = 'array' and e.paid_unit_ids ? l.id))
  ) then
    return 'You get this certificate when the module is yours: enrol, and pay for it if the course is not free.';
  end if;

  select count(*),
         count(*) filter (where exists (select 1 from public.progress p where p.user_id = p_user_id and p.course_id = l.course_id
                                          and p.lesson_id = l.id and p.completion_status = 'completed')),
         count(*) filter (where private.lesson_has_content(l.course_id, l.id)),
         bool_and(private.unit_assessments_submitted(p_user_id, l.course_id, l.id))
    into parts, done, filled, tasks_done
  from public.lessons l
  where l.course_id = p_course_id and l.module_id = p_module_id and l.publication_status is distinct from 'draft';

  if parts < 1 or filled < parts then return 'The content of this module is not complete yet.'; end if;
  if done < parts then return 'Complete every part of this module first.'; end if;
  if not tasks_done or exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id and m.module_id = p_module_id and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
      and not exists (select 1 from public.submissions s where s.material_id = m.id and s.user_id = p_user_id)
  ) then
    return 'Hand in every task and the module assessment first.';
  end if;
  return private.not_passed(p_user_id, p_course_id, p_module_id);
end;
$$;

create or replace function private.course_certificate_problem(p_user_id text, p_course_id text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts integer; done integer; filled integer; tasks_done boolean;
begin
  if not exists (select 1 from public.enrolments e where e.user_id = p_user_id and e.course_id = p_course_id
                   and e.status = 'active' and (e.access_scope is null or e.access_scope = 'full')) then
    return 'You get this certificate when the whole course is yours: enrol, and pay for it if the course is not free.';
  end if;
  select count(*),
         count(*) filter (where exists (select 1 from public.progress p where p.user_id = p_user_id and p.course_id = l.course_id
                                          and p.lesson_id = l.id and p.completion_status = 'completed')),
         count(*) filter (where private.lesson_has_content(l.course_id, l.id)),
         bool_and(private.unit_assessments_submitted(p_user_id, l.course_id, l.id))
    into parts, done, filled, tasks_done
  from public.lessons l where l.course_id = p_course_id and l.publication_status is distinct from 'draft';
  if parts < 1 or filled < parts then return 'The content of this course is not complete yet.'; end if;
  if done < parts then return 'Complete every part of the course first.'; end if;
  if not tasks_done or not private.module_assessments_submitted(p_user_id, p_course_id) then
    return 'Hand in every task and every module assessment first.';
  end if;
  return private.not_passed(p_user_id, p_course_id, null);
end;
$$;

-- As before, with the GPA of each semester. The grade points are out of 5.
create or replace function public.issue_transcript(p_course_id text)
returns public.transcripts
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me text := private.app_uid();
  cert public.certificates;
  tr public.transcripts;
  r jsonb;
  pct numeric;
  gpa numeric;
  entry jsonb;
  new_id text;
  stamp text;
begin
  cert := private.make_certificate(p_course_id, null);
  if cert.status <> 'active' then perform private.deny('The certificate of this course was cancelled, so there is no transcript. Please contact us.'); end if;

  r := private.course_results(me, p_course_id);
  pct := (r ->> 'percent')::numeric;
  gpa := (r ->> 'gpa')::numeric;
  entry := jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('courseId', p_course_id, 'courseTitle', cert.course_title, 'serviceId', cert.service_id,
    'category', cert.category, 'completedUnits', cert.completed_units_count, 'totalUnits', cert.total_units_count, 'completionPercent', 100,
    'gradedUnitsCount', (r ->> 'marked')::int, 'courseAveragePercent', pct, 'courseGradeLetter', coalesce(private.grade_letter_for(pct), 'P'), 'courseGpa', gpa,
    'courseStanding', private.standing_for(gpa), 'units', '[]'::jsonb, 'modules', r -> 'modules', 'terms', r -> 'terms')));

  select * into tr from public.transcripts x where x.user_id = me and x.scope_course_id = p_course_id;
  if found then
    if tr.status = 'active' and (tr.courses is distinct from entry or (tr.signer_ids = '{}' and private.active_signer_ids() <> '{}')) then
      update public.transcripts set courses = entry, graded_units_count = (r ->> 'marked')::int, overall_average_percent = pct,
          overall_grade_letter = coalesce(private.grade_letter_for(pct), 'P'), cgpa = gpa, academic_standing = private.standing_for(gpa),
          signer_ids = case when signer_ids = '{}' then private.active_signer_ids() else signer_ids end, updated_at = now()
        where id = tr.id returning * into tr;
    end if;
    return tr;
  end if;

  new_id := private.document_number('SPT-TRN-FUL-');
  stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  insert into public.transcripts (id, verification_id, user_id, student_name, transcript_type, scope_course_id, scope_label, courses, total_courses_count,
    completed_units_total, total_units_across_scope, graded_units_count, overall_average_percent, overall_grade_letter, cgpa, gpa_scale, academic_standing,
    status, issued_at, issued_by, issued_by_uid, security_fingerprint, updated_at, signer_ids)
  values (new_id, new_id, me, cert.recipient_name, 'full', p_course_id, cert.course_title, entry, 1, cert.completed_units_count, cert.total_units_count,
    (r ->> 'marked')::int, pct, coalesce(private.grade_letter_for(pct), 'P'), gpa, '5.00 Scale', private.standing_for(gpa), 'active', stamp, 'system_transcript', me,
    upper(substr(encode(sha256(convert_to(concat_ws('|', new_id, me, p_course_id, cert.recipient_name, stamp), 'UTF8')), 'hex'), 1, 32)), now(), private.active_signer_ids())
  on conflict do nothing
  returning * into tr;
  if not found then select * into tr from public.transcripts x where x.user_id = me and x.scope_course_id = p_course_id; end if;
  return tr;
end;
$$;

revoke all on function private.counts_as(text, text, boolean), private.module_marks(text, text, text), private.has_three_parts(text, text),
  private.module_percent(text, text, text), private.course_results(text, text), private.not_passed(text, text, text),
  private.module_certificate_problem(text, text, text), private.course_certificate_problem(text, text)
  from public, anon, authenticated;
revoke all on function public.issue_transcript(text) from public, anon;
grant execute on function public.issue_transcript(text) to authenticated;
