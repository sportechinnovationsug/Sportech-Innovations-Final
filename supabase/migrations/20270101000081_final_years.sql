-- Final examinations by year (the owner's rule: the examination of a module changes every year).
-- Every question belongs to an examination year. An administrator chooses which year is in use for a module; papers take questions of that year only.
-- A year can be used when it has enough approved questions. Papers keep a copy of their questions, so older years and their marks do not change.

alter table private.final_questions add column exam_year integer not null default extract(year from now() at time zone 'Africa/Kampala')::int check (exam_year between 2026 and 2100);
alter table private.final_questions alter column exam_year drop default;
drop index private.final_questions_module_idx;
create index final_questions_module_idx on private.final_questions (course_id, module_id, exam_year, section);
alter table private.final_papers add column exam_year integer;
comment on column private.final_papers.exam_year is 'The examination year of the questions. Empty for papers from before the years.';

create table private.final_years (
  course_id text not null references public.courses (id) on delete cascade,
  module_id text not null,
  exam_year integer not null check (exam_year between 2026 and 2100),
  chosen_by text,
  chosen_at timestamptz not null default now(),
  primary key (course_id, module_id)
);
comment on table private.final_years is 'The examination year that is in use for a module. Without a row the final assessment is closed.';
alter table private.final_years enable row level security;
revoke all on private.final_years from public, anon, authenticated;

create or replace function private.final_year(p_course_id text, p_module_id text)
returns integer language sql stable security definer set search_path = '' as $$
  select exam_year from private.final_years where course_id = p_course_id and module_id = p_module_id
$$;

create or replace function private.final_year_or_now(p_course_id text, p_module_id text)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(private.final_year(p_course_id, p_module_id), extract(year from now() at time zone 'Africa/Kampala')::int)
$$;

-- Questions are written for a year from 2026 to next year.
create or replace function private.check_final_year(p_year integer)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if p_year is null or p_year not between 2026 and extract(year from now() at time zone 'Africa/Kampala')::int + 1 then
    raise exception 'Choose an examination year up to next year.' using errcode = '22023';
  end if;
  return p_year;
end;
$$;

-- Enough questions of the year in use, for a paper and for a second one with other questions: 40 short and 8 long ones.
create or replace function private.final_ready(p_course_id text, p_module_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where section = 'A') >= 40 and count(*) filter (where section = 'B') >= 8
  from private.final_questions
  where course_id = p_course_id and module_id = p_module_id and is_approved and exam_year = private.final_year(p_course_id, p_module_id)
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
  the_year integer;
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

  -- Only questions of the year in use. First those that this learner has not had (a copied question is the same question), then by chance. The options change places too.
  the_year := private.final_year(p_course_id, p_module_id);
  with pool as (
    select fq.*, row_number() over (partition by fq.section order by had.times, random()) as place
    from private.final_questions fq cross join lateral (
      select count(*) as times from private.final_papers x, jsonb_array_elements(x.questions) q
      where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id and (q ->> 'id' = fq.id::text or q ->> 'question' = fq.question)) had
    where fq.course_id = p_course_id and fq.module_id = p_module_id and fq.is_approved and fq.exam_year = the_year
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
  insert into private.final_papers (user_id, learner_name, course_id, module_id, exam_year, attempt, questions, talk, ends_at)
  values (me, coalesce(name, 'Learner'), p_course_id, p_module_id, the_year,
    (select coalesce(max(x.attempt), 0) + 1 from private.final_papers x where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id), picked, long_ones, now() + interval '120 minutes')
  returning * into f;
  return private.final_for_learner(f);
end;
$$;

-- ---------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------
drop function public.final_questions(text, text);
create or replace function public.final_questions(p_course_id text, p_module_id text, p_year integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_course_staff(p_course_id) then perform private.deny('Only staff can read the questions.'); end if;
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', q.id, 'section', q.section, 'question', q.question, 'options', q.options, 'correct', q.correct, 'note', q.note,
    'isApproved', q.is_approved, 'canChange', private.manages_course(q.course_id) or (not q.is_approved and q.created_by = private.app_uid()))) order by q.section, q.created_at, q.id)
    from private.final_questions q where q.course_id = p_course_id and q.module_id = p_module_id and q.exam_year = coalesce(p_year, private.final_year_or_now(p_course_id, p_module_id))), '[]'::jsonb);
end;
$$;

-- The year in use and the questions of every year: {"m1": {"inUse": 2027, "years": [{"year": 2027, "a": 40, "b": 8, "waiting": 2}]}}
-- a, b and waiting beside them belong to the year in use, or to this year when none is in use.
create or replace function public.final_question_counts(p_course_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_course_staff(p_course_id) then coalesce((select jsonb_object_agg(module_id, one) from (
    select x.module_id, jsonb_build_object('inUse', private.final_year(p_course_id, x.module_id),
      'a', coalesce(sum(x.a) filter (where x.exam_year = private.final_year_or_now(p_course_id, x.module_id)), 0),
      'b', coalesce(sum(x.b) filter (where x.exam_year = private.final_year_or_now(p_course_id, x.module_id)), 0),
      'waiting', coalesce(sum(x.w) filter (where x.exam_year = private.final_year_or_now(p_course_id, x.module_id)), 0),
      'years', jsonb_agg(jsonb_build_object('year', x.exam_year, 'a', x.a, 'b', x.b, 'waiting', x.w) order by x.exam_year desc)) as one
    from (select module_id, exam_year, count(*) filter (where section = 'A' and is_approved) a, count(*) filter (where section = 'B' and is_approved) b, count(*) filter (where not is_approved) w
          from private.final_questions where course_id = p_course_id group by module_id, exam_year) x group by x.module_id) y), '{}'::jsonb) else '{}'::jsonb end
$$;

-- As before. A new question goes into the year that is given; changing a question does not move it to another year.
create or replace function public.save_final_question(p_course_id text, p_module_id text, p_question jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  boss boolean := private.manages_course(p_course_id);
  q private.final_questions;
  new_id uuid := nullif(p_question ->> 'id', '')::uuid;
  part text := p_question ->> 'section';
  the_year integer := private.check_final_year(coalesce((p_question ->> 'year')::int, private.final_year_or_now(p_course_id, p_module_id)));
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
  insert into private.final_questions (course_id, module_id, exam_year, section, question, options, correct, note, is_approved, created_by)
  values (p_course_id, p_module_id, the_year, part, btrim(p_question ->> 'question'), case when part = 'A' then p_question -> 'options' end, case when part = 'A' then (p_question ->> 'correct')::int end,
    nullif(btrim(coalesce(p_question ->> 'note', '')), ''), boss, private.app_uid()) returning id into new_id;
  return new_id;
end;
$$;

drop function public.approve_final_questions(text, text);
create or replace function public.approve_final_questions(p_course_id text, p_module_id text, p_year integer default null)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  if not private.manages_course(p_course_id) then perform private.deny('Only an administrator can approve questions.'); end if;
  update private.final_questions set is_approved = true, updated_at = now() where course_id = p_course_id and module_id = p_module_id and not is_approved
    and exam_year = coalesce(p_year, private.final_year_or_now(p_course_id, p_module_id));
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Puts a copy of the approved questions of one year into a year that is still empty.
create or replace function public.copy_final_year(p_course_id text, p_module_id text, p_from integer, p_to integer)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  if not private.manages_course(p_course_id) or not private.is_not_suspended() then perform private.deny('Only an administrator can copy the questions of a year.'); end if;
  perform private.check_final_year(p_to);
  perform pg_advisory_xact_lock(hashtextextended('final-year:' || p_course_id || ':' || p_module_id, 0));
  if exists (select 1 from private.final_questions where course_id = p_course_id and module_id = p_module_id and exam_year = p_to) then
    raise exception 'The year % has questions already.', p_to using errcode = '22023';
  end if;
  insert into private.final_questions (course_id, module_id, exam_year, section, question, options, correct, note, is_approved, created_by, created_at)
  select course_id, module_id, p_to, section, question, options, correct, note, true, private.app_uid(), now() + row_number() over (order by section, created_at, id) * interval '1 microsecond'
  from private.final_questions where course_id = p_course_id and module_id = p_module_id and exam_year = p_from and is_approved;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'The year % has no approved questions to copy.', p_from using errcode = '22023'; end if;
  return n;
end;
$$;

-- From now on new papers of this module take questions of this year. Papers that were started keep theirs.
create or replace function public.use_final_year(p_course_id text, p_module_id text, p_year integer)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.manages_course(p_course_id) or not private.is_not_suspended() then perform private.deny('Only an administrator can choose the examination year.'); end if;
  if (select count(*) filter (where section = 'A') < 40 or count(*) filter (where section = 'B') < 8 from private.final_questions
      where course_id = p_course_id and module_id = p_module_id and exam_year = p_year and is_approved) then
    raise exception 'This year needs at least 40 short and 8 long approved questions first.' using errcode = '22023';
  end if;
  insert into private.final_years (course_id, module_id, exam_year, chosen_by) values (p_course_id, p_module_id, p_year, private.app_uid())
  on conflict (course_id, module_id) do update set exam_year = excluded.exam_year, chosen_by = excluded.chosen_by, chosen_at = now();
end;
$$;

-- As before, with the examination year.
create or replace function private.final_row(f private.final_papers)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', f.id, 'learnerName', f.learner_name, 'courseId', f.course_id, 'courseTitle', c.title,
    'moduleTitle', (select m ->> 'title' from jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m where m ->> 'id' = f.module_id limit 1),
    'examYear', f.exam_year, 'attempt', f.attempt, 'state', f.state, 'handedInAt', f.handed_in_at, 'marksA', f.marks_a, 'marks', f.marks, 'talkOk', f.talk_ok, 'markedByName', f.marked_by_name, 'adminNote', f.admin_note,
    'needsMeeting', case when f.state = 'approved' and private.final_block(f.user_id, f.course_id, f.module_id) like 'You have had three%' then true end))
  from public.courses c where c.id = f.course_id
$$;

revoke all on function public.final_questions(text, text, integer), public.approve_final_questions(text, text, integer), public.copy_final_year(text, text, integer, integer),
  public.use_final_year(text, text, integer) from public, anon;
grant execute on function public.final_questions(text, text, integer), public.approve_final_questions(text, text, integer), public.copy_final_year(text, text, integer, integer),
  public.use_final_year(text, text, integer) to authenticated;
revoke all on function private.final_year(text, text), private.final_year_or_now(text, text), private.check_final_year(integer) from public, anon, authenticated;
