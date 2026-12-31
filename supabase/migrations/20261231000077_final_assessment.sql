-- The final assessment of a module (grading, step 4): 60 of the 100 marks.
--   * Section A: 20 short questions, marked here. Section B: 4 longer questions of 10 marks, marked by an educator.
--   * 2 hours. The questions are picked at random from a larger set, and a new paper takes questions that the learner has not had.
--   * It opens with 16 of the 40 marks for coursework and project. After handing in, the learner explains two answers in a call or video.
--   * The better paper counts. After three results below 50 an educator meets the learner first. A low pass (below 60) can be improved once.
-- The questions, the answers, the papers and their marks are in private tables. Everything goes through the functions below.
-- Also: a sheet of its own for industrial training, and how a module is marked ('marking' in the modules of a course).

-- 'parts' (20 + 20 + 60), 'whole' (one project of 100 marks) or 'training' (industrial training, 100 marks).
create or replace function private.module_marking(p_course_id text, p_module_id text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when m ->> 'marking' in ('whole', 'training') then m ->> 'marking' end
    from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
    where c.id = p_course_id and m ->> 'id' = p_module_id limit 1), 'parts')
$$;

create or replace function private.has_three_parts(p_course_id text, p_module_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
                 where c.id = p_course_id and c.grading_scheme = 'full' and m ->> 'id' = p_module_id) and private.module_marking(p_course_id, p_module_id) = 'parts';
$$;

create table private.final_questions (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses (id) on delete cascade,
  module_id text not null,
  section text not null check (section in ('A', 'B')),
  question text not null check (length(btrim(question)) between 5 and 4000),
  options jsonb,
  correct integer,
  note text check (length(note) <= 8000),
  is_approved boolean not null default false,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (section = 'B' or (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6 and correct between 0 and jsonb_array_length(options) - 1))
);
comment on column private.final_questions.note is 'Section A: why the answer is right. Section B: the marking guide.';
create index final_questions_module_idx on private.final_questions (course_id, module_id, section);

create table private.final_papers (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  learner_name text not null,
  course_id text not null references public.courses (id) on delete cascade,
  module_id text not null,
  attempt integer not null,
  state text not null default 'open' check (state in ('open', 'handed_in', 'marked', 'approved', 'void')),
  questions jsonb not null,
  answers jsonb not null default '{}',
  talk jsonb not null default '[]',
  talk_link text,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  handed_in_at timestamptz,
  marks_a numeric,
  lines jsonb,
  marks numeric check (marks between 0 and 60),
  talk_ok boolean,
  comment text,
  marked_by text,
  marked_by_name text,
  marked_at timestamptz,
  approved_by text,
  approved_at timestamptz,
  admin_note text,
  unique (user_id, course_id, module_id, attempt)
);
create unique index final_papers_one_open on private.final_papers (user_id, course_id, module_id) where state in ('open', 'handed_in', 'marked');
create index final_papers_course_idx on private.final_papers (course_id, state);
create trigger a_require_confirmed_age before insert on private.final_papers
  for each row execute function private.require_confirmed_age();

-- An educator has met the learner after three results below 50.
create table private.final_permits (
  user_id text not null,
  course_id text not null references public.courses (id) on delete cascade,
  module_id text not null,
  given_by text not null,
  given_at timestamptz not null default now()
);
create index final_permits_idx on private.final_permits (user_id, course_id, module_id);
create index final_permits_course_idx on private.final_permits (course_id);

alter table private.final_questions enable row level security;
alter table private.final_papers enable row level security;
alter table private.final_permits enable row level security;
revoke all on private.final_questions, private.final_papers, private.final_permits from public, anon, authenticated;

-- Enough questions for a paper and for a second one with other questions: 40 short and 8 long ones.
create or replace function private.final_ready(p_course_id text, p_module_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where section = 'A') >= 40 and count(*) filter (where section = 'B') >= 8
  from private.final_questions where course_id = p_course_id and module_id = p_module_id and is_approved
$$;

-- What a task counts for: a module assessment (quiz, test) is coursework now; the final assessment has its own papers.
create or replace function private.counts_as(p_type text, p_module_id text, p_gradable boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_type = 'project' then 'project'
    when p_type in ('quiz', 'test') then 'quiz'
    when p_type in ('assignment', 'question') or p_gradable then 'assignment'
  end;
$$;

-- As before, with the final assessment from the papers.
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
  ), papers as (
    -- The better paper counts. While a newer one waits for its marks, there is no result yet.
    select max(f.marks) filter (where f.state = 'approved') as best, coalesce(bool_or(f.state in ('handed_in', 'marked')), false) as waits
    from private.final_papers f where f.user_id = p_user_id and f.course_id = p_course_id and f.module_id = p_module_id
  ), rest as (
    select (select count(*) from tasks where part = 'project') as projects, (select max(pct) from tasks where part = 'project') / 100 * 20 as project,
           p.best as final, private.final_ready(p_course_id, p_module_id) as ready, p.waits or coalesce((select bool_or(waits) from tasks), false) as waits
    from papers p
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'lines', c.lines, 'coursework', round(c.marks, 1), 'project', round(r.project, 1),
    'final', round(r.final, 1),
    'soFar', round(coalesce(c.marks, 0) + coalesce(r.project, 0), 1), 'needed', 16,
    'isReady', c.marks is not null and r.projects > 0 and r.ready,
    'isOpen', coalesce(c.marks, 0) + coalesce(r.project, 0) >= 16,
    'waits', r.waits,
    'percent', case when c.marks is not null and r.projects > 0 and r.final is not null and not r.waits
                    then round(c.marks + coalesce(r.project, 0) + r.final) end))
  from coursework c, rest r;
$$;

-- As before, and whether a module was retaken.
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
    select m.id, 0 as grp, m.n, m.v ->> 'title' as title, nullif(btrim(coalesce(m.v ->> 'code', '')), '') as code,
           concat_ws(', ', nullif(btrim(coalesce(m.v ->> 'year', '')), ''), nullif(btrim(coalesce(m.v ->> 'semester', '')), '')) as term,
           private.module_percent(p_user_id, p_course_id, m.id) as pct,
           (select sum(p.hours) from parts p where p.module_id = m.id) as hours,
           case when private.has_three_parts(p_course_id, m.id) then private.module_marks(p_user_id, p_course_id, m.id) else '{}'::jsonb end as marks,
           case when (m.v ->> 'direct') = 'true' then '[]'::jsonb else (
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('number', m.n || '.' || p.n, 'title', p.title, 'percent', p.pct)) order by p.n)
             from parts p where p.module_id = m.id) end as parts
    from modules m where exists (select 1 from parts p where p.module_id = m.id)
    union all
    select null, 1, p.n, p.title, null, concat_ws(', ', nullif(btrim(coalesce(p.year, '')), ''), nullif(btrim(coalesce(p.semester, '')), '')), p.pct, p.hours, '{}'::jsonb, '[]'::jsonb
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
      'retaken', case when grp = 0 and (select count(*) from private.final_papers f where f.user_id = p_user_id and f.course_id = p_course_id and f.module_id = numbered.id and f.state = 'approved') > 1 then true end,
      'percent', pct, 'letter', coalesce(private.grade_letter_for(pct), 'P'), 'gradePoint', points, 'parts', parts)) order by grp, n), '[]'::jsonb),
    'terms', (select coalesce(jsonb_agg(jsonb_build_object('term', t.term, 'gpa', t.gpa) order by t.place), '[]'::jsonb) from terms t),
    'marked', count(pct),
    'percent', round(sum(pct * weight) / nullif(sum(weight) filter (where pct is not null), 0)),
    'gpa', round(sum(points * weight) / nullif(sum(weight) filter (where points is not null), 0), 2))
  from numbered;
$$;

-- ---------------------------------------------------------------------
-- The learner
-- ---------------------------------------------------------------------
create or replace function private.finish_final(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update private.final_papers f set state = 'handed_in', handed_in_at = least(now(), f.ends_at),
    marks_a = (select count(*) from jsonb_array_elements(f.questions) q where q ->> 'section' = 'A' and f.answers -> (q ->> 'id') = q -> 'correct')
  where f.id = p_id and f.state = 'open'
$$;

-- A paper whose time is over is handed in with the answers that were saved. Two minutes are left for a slow connection.
create or replace function private.close_late_finals()
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.finish_final(f.id) from private.final_papers f where f.state = 'open' and f.ends_at + interval '2 minutes' < now();
end;
$$;

-- Why this learner cannot start a paper now. Nothing when they can.
create or replace function private.final_block(p_user_id text, p_course_id text, p_module_id text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  m jsonb;
  before numeric;
  first_pass integer;
  best numeric;
  last_try integer;
  low integer;
begin
  if not private.has_three_parts(p_course_id, p_module_id) or not private.final_ready(p_course_id, p_module_id) then return 'The final assessment of this module is not ready yet.'; end if;
  if exists (select 1 from private.final_papers f where f.user_id = p_user_id and f.course_id = p_course_id and f.module_id = p_module_id and f.state in ('handed_in', 'marked')) then
    return 'Your last paper is being marked. You see the result here when it is ready.';
  end if;
  m := private.module_marks(p_user_id, p_course_id, p_module_id);
  if not (m ->> 'isOpen')::boolean then return 'You need 16 of the 40 marks for coursework and project first.'; end if;
  before := (m ->> 'soFar')::numeric;
  select min(attempt) filter (where round(before + marks) >= 50), max(round(before + marks)), max(attempt) into first_pass, best, last_try
  from private.final_papers where user_id = p_user_id and course_id = p_course_id and module_id = p_module_id and state = 'approved';
  if best >= 60 then return 'You have passed this module.'; end if;
  if first_pass is not null and last_try > first_pass then return 'You have passed this module, and your one extra try is used.'; end if;
  select count(*) into low from private.final_papers f
  where f.user_id = p_user_id and f.course_id = p_course_id and f.module_id = p_module_id and f.state = 'approved' and round(before + f.marks) < 50
    and f.approved_at > coalesce((select max(p.given_at) from private.final_permits p where p.user_id = p_user_id and p.course_id = p_course_id and p.module_id = p_module_id), '-infinity');
  if first_pass is null and low >= 3 then return 'You have had three results below 50. Talk with your educator first. Then the educator opens a new try for you.'; end if;
  return null;
end;
$$;

-- What the learner may see of a paper: never which answer is right.
create or replace function private.final_for_learner(f private.final_papers)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', f.id, 'moduleId', f.module_id, 'attempt', f.attempt, 'state', case f.state when 'marked' then 'handed_in' else f.state end,
    'startedAt', f.started_at, 'endsAt', f.ends_at, 'handedInAt', f.handed_in_at,
    'secondsLeft', case when f.state = 'open' then greatest(0, floor(extract(epoch from f.ends_at - now()))) end,
    'questions', case when f.state = 'open' then (select jsonb_agg(q - 'correct' - 'note' order by n) from jsonb_array_elements(f.questions) with ordinality x(q, n)) end,
    'answers', case when f.state = 'open' then f.answers end,
    'talk', case when f.state <> 'open' then (select jsonb_agg(q ->> 'question' order by n) from jsonb_array_elements(f.questions) with ordinality x(q, n) where f.talk ? (q ->> 'id')) end,
    'talkLink', f.talk_link,
    'comment', case when f.state in ('approved', 'void') then f.comment end,
    'marks', case when f.state = 'approved' then f.marks end, 'marksA', case when f.state = 'approved' then f.marks_a end,
    'lines', case when f.state = 'approved' then (select jsonb_agg(jsonb_build_object('question', q ->> 'question', 'marks', f.lines -> (q ->> 'id') -> 'marks', 'comment', f.lines -> (q ->> 'id') -> 'comment') order by n)
                                                  from jsonb_array_elements(f.questions) with ordinality x(q, n) where q ->> 'section' = 'B') end))
$$;

-- Every module of the course with a final assessment: the marks so far, the papers, and why a new one cannot start.
create or replace function public.my_finals(p_course_id text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me text := private.app_uid();
begin
  if me is null or not private.is_signed_in() or not private.has_active_enrolment(p_course_id) then return '[]'::jsonb; end if;
  perform private.close_late_finals();
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('moduleId', m ->> 'id', 'result', private.module_marks(me, p_course_id, m ->> 'id'), 'block', private.final_block(me, p_course_id, m ->> 'id'),
      'papers', (select coalesce(jsonb_agg(private.final_for_learner(f) - 'questions' - 'answers' order by f.attempt desc), '[]'::jsonb) from private.final_papers f
                 where f.user_id = me and f.course_id = p_course_id and f.module_id = m ->> 'id'))) order by n)
    from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) with ordinality x(m, n)
    where c.id = p_course_id and private.has_three_parts(p_course_id, m ->> 'id') and private.final_ready(p_course_id, m ->> 'id')
      and private.can_read_material(p_course_id, null, m ->> 'id')), '[]'::jsonb);
end;
$$;

create or replace function public.start_final(p_course_id text, p_module_id text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me text := private.app_uid();
  f private.final_papers;
  why text;
  name text;
  picked jsonb;
  long_ones jsonb;
begin
  if me is null or not private.is_signed_in() or not private.is_not_suspended() then perform private.deny('Please sign in first.'); end if;
  if not private.has_active_enrolment(p_course_id) or not private.can_read_material(p_course_id, null, p_module_id) then
    perform private.deny('You can take this assessment when the module is yours.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('final:' || me, 0));
  perform private.close_late_finals();
  select * into f from private.final_papers x where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id and x.state = 'open';
  if found then return private.final_for_learner(f); end if;
  why := private.final_block(me, p_course_id, p_module_id);
  if why is not null then perform private.deny(why); end if;

  -- First the questions that this learner has not had, then by chance. The options change places too.
  with had as (
    select q ->> 'id' as id, count(*) as times from private.final_papers x, jsonb_array_elements(x.questions) q
    where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id group by 1
  ), pool as (
    select fq.*, row_number() over (partition by fq.section order by coalesce(had.times, 0), random()) as place
    from private.final_questions fq left join had on had.id = fq.id::text
    where fq.course_id = p_course_id and fq.module_id = p_module_id and fq.is_approved
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id, 'section', p.section, 'question', p.question, 'note', p.note, 'options', o.options, 'correct', o.correct)) order by p.section, p.place)
    into picked
  from pool p left join lateral (
    select jsonb_agg(v order by r) as options, (max(r) filter (where i - 1 = p.correct) - 1)::int as correct
    from (select v, i, row_number() over (order by random()) as r from jsonb_array_elements(p.options) with ordinality t(v, i)) s
  ) o on p.section = 'A'
  where p.place <= case p.section when 'A' then 20 else 4 end;

  -- Two of the long answers are explained afterwards.
  select jsonb_agg(id) into long_ones from (select q ->> 'id' as id from jsonb_array_elements(picked) q where q ->> 'section' = 'B' order by random() limit 2) s;
  select coalesce(nullif(p.display_name, ''), p.email) into name from public.profiles p where p.app_uid = me or p.id::text = me limit 1;
  insert into private.final_papers (user_id, learner_name, course_id, module_id, attempt, questions, talk, ends_at)
  values (me, coalesce(name, 'Learner'), p_course_id, p_module_id,
    (select coalesce(max(x.attempt), 0) + 1 from private.final_papers x where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id), picked, long_ones, now() + interval '120 minutes')
  returning * into f;
  return private.final_for_learner(f);
end;
$$;

-- Only answers to the questions of this paper are kept.
create or replace function private.clean_answers(p_questions jsonb, p_answers jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(q ->> 'id', case when q ->> 'section' = 'B' then to_jsonb(left(p_answers ->> (q ->> 'id'), 8000)) else p_answers -> (q ->> 'id') end), '{}'::jsonb)
  from jsonb_array_elements(p_questions) q
  where jsonb_typeof(p_answers) = 'object' and jsonb_typeof(p_answers -> (q ->> 'id')) = case q ->> 'section' when 'B' then 'string' else 'number' end
$$;

-- Saves the answers, while the time runs. With p_done the paper is handed in.
create or replace function public.save_final(p_id uuid, p_answers jsonb, p_done boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers;
begin
  select * into f from private.final_papers x where x.id = p_id and x.user_id = private.app_uid() for update;
  if not found or not private.is_not_suspended() then perform private.deny('This paper is not yours.'); end if;
  if f.state = 'open' and now() <= f.ends_at + interval '2 minutes' then
    update private.final_papers set answers = private.clean_answers(f.questions, p_answers) where id = p_id;
    if p_done then perform private.finish_final(p_id); end if;
  elsif f.state = 'open' then
    perform private.finish_final(p_id);
  end if;
  select * into f from private.final_papers x where x.id = p_id;
  return private.final_for_learner(f) - 'questions' - 'answers';
end;
$$;

-- The learner sends the link of the video in which the two answers are explained.
create or replace function public.send_final_talk(p_id uuid, p_link text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(p_link, '') !~ '^https://\S+$' or length(p_link) > 500 then raise exception 'Please paste a link that begins with https://' using errcode = '22023'; end if;
  update private.final_papers set talk_link = p_link where id = p_id and user_id = private.app_uid() and state = 'handed_in';
  if not found then perform private.deny('This paper is already marked, so the link cannot change any more.'); end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Staff: the questions
-- ---------------------------------------------------------------------
create or replace function private.manages_course(p_course_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_education_admin() and private.admin_has_education_service(private.course_service_id(p_course_id))
$$;

create or replace function public.final_questions(p_course_id text, p_module_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_course_staff(p_course_id) then perform private.deny('Only staff can read the questions.'); end if;
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', q.id, 'section', q.section, 'question', q.question, 'options', q.options, 'correct', q.correct, 'note', q.note,
    'isApproved', q.is_approved, 'canChange', private.manages_course(q.course_id) or (not q.is_approved and q.created_by = private.app_uid()))) order by q.section, q.created_at, q.id)
    from private.final_questions q where q.course_id = p_course_id and q.module_id = p_module_id), '[]'::jsonb);
end;
$$;

-- How many approved questions each module has: {"m1": {"a": 40, "b": 8, "waiting": 2}}
create or replace function public.final_question_counts(p_course_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_course_staff(p_course_id) then coalesce((select jsonb_object_agg(module_id, jsonb_build_object('a', a, 'b', b, 'waiting', w)) from (
    select module_id, count(*) filter (where section = 'A' and is_approved) a, count(*) filter (where section = 'B' and is_approved) b, count(*) filter (where not is_approved) w
    from private.final_questions where course_id = p_course_id group by module_id) x), '{}'::jsonb) else '{}'::jsonb end
$$;

-- An administrator's question counts at once; an educator's waits for approval.
create or replace function public.save_final_question(p_course_id text, p_module_id text, p_question jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  boss boolean := private.manages_course(p_course_id);
  q private.final_questions;
  new_id uuid := nullif(p_question ->> 'id', '')::uuid;
  part text := p_question ->> 'section';
begin
  if not private.is_course_staff(p_course_id) or not private.is_not_suspended() then perform private.deny('Only staff can write questions.'); end if;
  if not exists (select 1 from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m where c.id = p_course_id and m ->> 'id' = p_module_id) then
    perform private.deny('Choose a module of this course.');
  end if;
  if part is null or part not in ('A', 'B') or length(btrim(coalesce(p_question ->> 'question', ''))) < 5 then raise exception 'Please write the question.' using errcode = '22023'; end if;
  if part = 'A' and (jsonb_typeof(p_question -> 'options') is distinct from 'array' or jsonb_array_length(p_question -> 'options') not between 2 and 6
     or exists (select 1 from jsonb_array_elements(p_question -> 'options') o where jsonb_typeof(o) <> 'string' or length(btrim(o #>> '{}')) not between 1 and 500)
     or jsonb_typeof(p_question -> 'correct') is distinct from 'number' or (p_question ->> 'correct')::numeric not in (select generate_series(0, jsonb_array_length(p_question -> 'options') - 1))) then
    raise exception 'A short question needs 2 to 6 answers, and one of them must be marked as right.' using errcode = '22023';
  end if;
  if new_id is not null then
    select * into q from private.final_questions x where x.id = new_id and x.course_id = p_course_id for update;
    if not found or not (boss or (not q.is_approved and q.created_by = private.app_uid())) then perform private.deny('Only an administrator can change this question now.'); end if;
    update private.final_questions set section = part, question = btrim(p_question ->> 'question'), options = case when part = 'A' then p_question -> 'options' end,
      correct = case when part = 'A' then (p_question ->> 'correct')::int end, note = nullif(btrim(coalesce(p_question ->> 'note', '')), ''), is_approved = boss, updated_at = now() where id = new_id;
    return new_id;
  end if;
  insert into private.final_questions (course_id, module_id, section, question, options, correct, note, is_approved, created_by)
  values (p_course_id, p_module_id, part, btrim(p_question ->> 'question'), case when part = 'A' then p_question -> 'options' end, case when part = 'A' then (p_question ->> 'correct')::int end,
    nullif(btrim(coalesce(p_question ->> 'note', '')), ''), boss, private.app_uid()) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.delete_final_question(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from private.final_questions q where q.id = p_id and (private.manages_course(q.course_id) or (private.is_course_staff(q.course_id) and not q.is_approved and q.created_by = private.app_uid()));
  if not found then perform private.deny('Only an administrator can delete this question.'); end if;
end;
$$;

create or replace function public.approve_final_questions(p_course_id text, p_module_id text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  if not private.manages_course(p_course_id) then perform private.deny('Only an administrator can approve questions.'); end if;
  update private.final_questions set is_approved = true, updated_at = now() where course_id = p_course_id and module_id = p_module_id and not is_approved;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------------------------------------------------------------------
-- Staff: marking
-- ---------------------------------------------------------------------
create or replace function private.final_row(f private.final_papers)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', f.id, 'learnerName', f.learner_name, 'courseId', f.course_id, 'courseTitle', c.title,
    'moduleTitle', (select m ->> 'title' from jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m where m ->> 'id' = f.module_id limit 1),
    'attempt', f.attempt, 'state', f.state, 'handedInAt', f.handed_in_at, 'marksA', f.marks_a, 'marks', f.marks, 'talkOk', f.talk_ok, 'markedByName', f.marked_by_name, 'adminNote', f.admin_note,
    'needsMeeting', case when f.state = 'approved' and private.final_block(f.user_id, f.course_id, f.module_id) like 'You have had three%' then true end))
  from public.courses c where c.id = f.course_id
$$;

-- The papers that wait for marks or for approval, and the last 50 that are finished. Nobody marks their own paper.
create or replace function public.final_papers()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_signed_in() or not private.is_not_suspended() then return '[]'::jsonb; end if;
  perform private.close_late_finals();
  return coalesce((select jsonb_agg(private.final_row(f) order by case f.state when 'marked' then 1 when 'handed_in' then 0 else 2 end, f.handed_in_at) from private.final_papers f
    where f.id in (
      (select x.id from private.final_papers x where x.state in ('handed_in', 'marked') and x.user_id <> private.app_uid() and private.is_course_staff(x.course_id))
      union all (select x.id from private.final_papers x where x.state in ('approved', 'void') and x.user_id <> private.app_uid() and private.is_course_staff(x.course_id) order by x.approved_at desc limit 50))), '[]'::jsonb);
end;
$$;

create or replace function private.staff_paper(p_id uuid)
returns private.final_papers language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers;
begin
  select * into f from private.final_papers x where x.id = p_id for update;
  if not found or f.state = 'open' or f.user_id = private.app_uid() or not private.is_course_staff(f.course_id) or not private.is_not_suspended() then
    perform private.deny('You cannot open this paper.');
  end if;
  return f;
end;
$$;

create or replace function public.final_paper(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers := private.staff_paper(p_id);
begin
  return private.final_row(f) || jsonb_strip_nulls(jsonb_build_object('questions', f.questions, 'answers', f.answers, 'talk', f.talk, 'talkLink', f.talk_link, 'lines', f.lines, 'comment', f.comment,
    'startedAt', f.started_at, 'canApprove', private.manages_course(f.course_id)));
end;
$$;

create or replace function private.close_final(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers;
begin
  update private.final_papers set state = case when talk_ok then 'approved' else 'void' end, approved_by = private.app_uid(), approved_at = now(), admin_note = null where id = p_id returning * into f;
  perform private.notify(f.user_id, 'education', 'work_graded', case when f.talk_ok then 'Your final assessment is marked' else 'Your final assessment does not count' end,
    case when f.talk_ok then 'Open the module to see your result.' else 'Open the module to read why. You can take a new paper.' end, 'learner-dashboard', f.id::text);
end;
$$;

-- p_lines: {"<question id>": {"marks": 7.5, "comment": "..."}} for the four long answers. p_talk_ok: the learner explained the two answers.
-- When not, the paper does not count and the learner takes a new one. An administrator's marks count at once.
create or replace function public.mark_final(p_id uuid, p_lines jsonb, p_talk_ok boolean, p_comment text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers := private.staff_paper(p_id);
  boss boolean := private.manages_course(f.course_id);
  q jsonb;
  mark numeric;
  total numeric := 0;
  clean jsonb := '{}'::jsonb;
begin
  if f.state in ('approved', 'void') and not boss then perform private.deny('This paper is finished. Only an administrator can change it.'); end if;
  if p_talk_ok is null then raise exception 'Say whether the learner explained the two answers.' using errcode = '22023'; end if;
  if not p_talk_ok and length(btrim(coalesce(p_comment, ''))) < 10 then raise exception 'Tell the learner why the paper does not count.' using errcode = '22023'; end if;
  for q in select v from jsonb_array_elements(f.questions) v where v ->> 'section' = 'B' loop
    if jsonb_typeof(p_lines -> (q ->> 'id') -> 'marks') is distinct from 'number' then
      if not p_talk_ok then continue; end if;
      raise exception 'Give marks for each of the long answers. Use 0 when there is nothing.' using errcode = '22023';
    end if;
    mark := (p_lines -> (q ->> 'id') ->> 'marks')::numeric;
    if mark < 0 or mark > 10 or mark * 2 <> floor(mark * 2) then raise exception 'An answer can have 0 to 10 marks, whole or half.' using errcode = '22023'; end if;
    total := total + mark;
    clean := clean || jsonb_build_object(q ->> 'id', jsonb_strip_nulls(jsonb_build_object('marks', mark, 'comment', nullif(left(btrim(coalesce(p_lines -> (q ->> 'id') ->> 'comment', '')), 1000), ''))));
  end loop;
  update private.final_papers set lines = clean, marks = coalesce(marks_a, 0) + total, talk_ok = p_talk_ok, comment = nullif(left(btrim(coalesce(p_comment, '')), 4000), ''), state = case when f.state in ('approved', 'void') then f.state else 'marked' end, admin_note = null,
    marked_by = private.app_uid(), marked_at = now(), marked_by_name = (select coalesce(nullif(p.display_name, ''), p.email) from public.profiles p where p.app_uid = private.app_uid() limit 1) where id = p_id;
  if boss then perform private.close_final(p_id); end if;
end;
$$;

-- An administrator approves the marks of an educator, or sends them back with a note.
create or replace function public.approve_final(p_id uuid, p_ok boolean, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers := private.staff_paper(p_id);
begin
  if not private.manages_course(f.course_id) then perform private.deny('Only an administrator can approve marks.'); end if;
  if f.state <> 'marked' then perform private.deny('This paper does not wait for approval.'); end if;
  if p_ok then perform private.close_final(p_id);
  else update private.final_papers set state = 'handed_in', admin_note = nullif(left(btrim(coalesce(p_note, '')), 1000), '') where id = p_id; end if;
end;
$$;

-- After the meeting that follows three results below 50.
create or replace function public.permit_final(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  f private.final_papers := private.staff_paper(p_id);
begin
  insert into private.final_permits (user_id, course_id, module_id, given_by) values (f.user_id, f.course_id, f.module_id, private.app_uid());
  perform private.notify(f.user_id, 'education', 'work_graded', 'You can take a new final assessment', 'Your educator opened a new try for you. Open the module when you are ready.', 'learner-dashboard', f.id::text);
end;
$$;

-- ---------------------------------------------------------------------
-- The marking sheet of industrial training
-- ---------------------------------------------------------------------
drop function private.marking_line(text);
create or replace function private.marking_line(p_kind text, p_key text)
returns numeric language sql immutable set search_path = '' as $$
  select case p_kind
    when 'project' then case p_key when 'plan' then 3 when 'skills' then 7 when 'work' then 4 when 'proof' then 2 when 'report' then 2 when 'talk' then 2 end
    when 'training' then case p_key when 'supervisor' then 40 when 'logbook' then 30 when 'report' then 20 when 'talk' then 10 end
  end::numeric
$$;

-- As before, for both sheets.
create or replace function private.marking_total(p_marking jsonb, p_max numeric, p_complete boolean)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  k text;
  line jsonb;
  mark numeric;
  total numeric := 0;
  kind text := coalesce(p_marking ->> 'kind', 'project');
  times numeric := p_max / case when kind = 'training' then 100 else 20 end;
begin
  if jsonb_typeof(p_marking) is distinct from 'object' or jsonb_typeof(p_marking -> 'lines') is distinct from 'object' or length(p_marking::text) > 9000
     or coalesce(jsonb_typeof(p_marking -> 'late'), 'boolean') <> 'boolean' or kind not in ('project', 'training') then
    raise exception 'This marking sheet is not complete.' using errcode = '22023';
  end if;
  for k, line in select key, value from jsonb_each(p_marking -> 'lines') loop
    if private.marking_line(kind, k) is null or coalesce(jsonb_typeof(line -> 'comment'), 'string') <> 'string' or coalesce(jsonb_typeof(line -> 'marks'), 'number') <> 'number' then
      raise exception 'This marking sheet is not right.' using errcode = '22023';
    end if;
    mark := (line ->> 'marks')::numeric;
    if mark is null then continue; end if;
    if mark < 0 or mark > private.marking_line(kind, k) * times or mark * 2 <> floor(mark * 2) then
      raise exception 'A line of the marking sheet has more marks than it can have, or a part smaller than a half.' using errcode = '22023';
    end if;
    total := total + mark;
  end loop;
  if p_complete and exists (select 1 from unnest(case when kind = 'training' then array['supervisor', 'logbook', 'report', 'talk'] else array['plan', 'skills', 'work', 'proof', 'report', 'talk'] end) x where p_marking -> 'lines' -> x ->> 'marks' is null) then
    raise exception 'Give marks on every line of the marking sheet.' using errcode = '22023';
  end if;
  -- Up to one week late: 2 marks of 20, or 10 of 100.
  if (p_marking ->> 'late')::boolean then total := greatest(0, total - p_max / 10); end if;
  return total;
end;
$$;

-- As before, and the sheet must be the one of the module.
create or replace function private.guard_marking()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  kind text;
begin
  if tg_op = 'INSERT' then
    if new.marking is not null and not private.is_trusted_backend() then perform private.deny('Only an educator can fill in the marking sheet.'); end if;
    return new;
  end if;
  if (new.marking, new.score, new.max_score, new.status) is not distinct from (old.marking, old.score, old.max_score, old.status) then return new; end if;
  if new.marking is distinct from old.marking and not private.is_trusted_backend()
     and not ((private.is_education_admin() and private.admin_has_education_service(old.service_id)) or private.educator_has_service(old.service_id)) then
    perform private.deny('Only an educator can fill in the marking sheet.');
  end if;
  if new.status not in ('graded', 'revision_requested') then return new; end if;
  select case when private.module_marking(m.course_id, m.module_id) = 'training' then 'training' else 'project' end into kind
  from public.learning_materials m where m.id = new.material_id and m.type = 'project' and m.module_id is not null;
  if new.marking is null then
    if kind is not null and new.status = 'graded' then perform private.deny('Mark this project with the marking sheet.'); end if;
    return new;
  end if;
  if kind is not null and kind <> coalesce(new.marking ->> 'kind', 'project') then raise exception 'This is not the marking sheet of this module.' using errcode = '22023'; end if;
  if new.max_score is null or new.max_score <= 0 or new.score is distinct from private.marking_total(new.marking, new.max_score, new.status = 'graded') then
    raise exception 'The marks are not the sum of the marking sheet.' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- As before, and the papers.
create or replace function private.delete_child(p_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  select * into r from public.parent_requests q where q.id = p_id and q.status = 'closed' for update;
  if not found then return; end if;
  if r.child_app_uid is not null then
    delete from public.certificates where user_id = r.child_app_uid;
    delete from public.transcripts where user_id = r.child_app_uid;
    delete from public.submissions where user_id = r.child_app_uid;
    delete from public.project_choices where user_id = r.child_app_uid;
    delete from private.final_papers where user_id = r.child_app_uid;
    delete from private.final_permits where user_id = r.child_app_uid;
    delete from public.progress where user_id = r.child_app_uid;
    delete from public.course_interactions where student_id = r.child_app_uid;
    delete from public.live_session_messages where user_id = r.child_app_uid;
    delete from public.live_session_participants where user_id = r.child_app_uid;
    delete from public.live_session_rtc_peers where viewer_id = r.child_app_uid;
    delete from public.sportech_talk_messages where user_id = r.child_app_uid;
    delete from public.notifications where user_id = r.child_app_uid;
    delete from public.updates_signups where user_id = r.child_app_uid;
    delete from public.error_reports where user_id = r.child_app_uid;
    delete from public.enrolments where user_id = r.child_app_uid;
    delete from public.email_queue where user_id = r.child_app_uid;
  end if;
  delete from public.updates_signups where lower(email) = r.child_email;
  delete from public.enquiries where lower(email) = r.child_email;
  delete from auth.users where id = r.child_user_id;
  delete from public.email_queue where source_id = r.id;
  delete from public.parent_requests where id = r.id;
end;
$$;

revoke all on function private.module_marking(text, text), private.has_three_parts(text, text), private.final_ready(text, text), private.counts_as(text, text, boolean), private.module_marks(text, text, text),
  private.course_results(text, text), private.finish_final(uuid), private.close_late_finals(), private.final_block(text, text, text), private.final_for_learner(private.final_papers), private.clean_answers(jsonb, jsonb),
  private.manages_course(text), private.final_row(private.final_papers), private.staff_paper(uuid), private.close_final(uuid), private.marking_line(text, text), private.marking_total(jsonb, numeric, boolean),
  private.guard_marking(), private.delete_child(text) from public, anon, authenticated;
revoke all on function public.my_finals(text), public.start_final(text, text), public.save_final(uuid, jsonb, boolean), public.send_final_talk(uuid, text), public.final_questions(text, text), public.final_question_counts(text),
  public.save_final_question(text, text, jsonb), public.delete_final_question(uuid), public.approve_final_questions(text, text), public.final_papers(), public.final_paper(uuid), public.mark_final(uuid, jsonb, boolean, text),
  public.approve_final(uuid, boolean, text), public.permit_final(uuid) from public, anon;
grant execute on function public.my_finals(text), public.start_final(text, text), public.save_final(uuid, jsonb, boolean), public.send_final_talk(uuid, text), public.final_questions(text, text), public.final_question_counts(text),
  public.save_final_question(text, text, jsonb), public.delete_final_question(uuid), public.approve_final_questions(text, text), public.final_papers(), public.final_paper(uuid), public.mark_final(uuid, jsonb, boolean, text),
  public.approve_final(uuid, boolean, text), public.permit_final(uuid) to authenticated;
