-- First the lesson, then "complete" (owner's wish, 31 Dec 2026):
--   * a sub-module without any content cannot be marked as completed;
--   * reading, videos and audio belong to one part of a course: a sub-module, or a module that has none;
--   * an assessment belongs to one such part, or to a whole module. Then it stands beside the sub-modules (module_id, no lesson_id).
-- Notes are read in the browser, so the database cannot see that; it checks what it can see.

alter table public.learning_materials add column module_id text check (module_id is null or module_id ~ '^[A-Za-z0-9_-]{1,64}$');
alter table public.learning_materials add constraint learning_materials_one_place check (module_id is null or nullif(lesson_id, '') is null);
create index learning_materials_module_idx on public.learning_materials (course_id, module_id) where module_id is not null;

create or replace function private.is_assessment(p_type text, p_gradable boolean)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_gradable, false) or coalesce(p_type, '') in ('assignment', 'quiz', 'test', 'project')
$$;

create or replace function private.guard_material_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_backend() or nullif(new.course_id, '') is null then return new; end if;
  if tg_op = 'UPDATE' and (new.course_id, new.lesson_id, new.module_id, new.type, new.is_gradable)
     is not distinct from (old.course_id, old.lesson_id, old.module_id, old.type, old.is_gradable) then
    return new;
  end if;
  if new.module_id is not null then
    if not private.is_assessment(new.type, new.is_gradable) then
      perform private.deny('Only an assessment can cover a whole module. Choose the sub-module for this material.');
    end if;
    if not exists (select 1 from public.courses c, jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
                   where c.id = new.course_id and m ->> 'id' = new.module_id) then
      perform private.deny('Choose a module of this course.');
    end if;
    return new;
  end if;
  -- The recording of a live lecture may belong to the course as a whole.
  if nullif(new.lesson_id, '') is null and new.live_session_id is not null then return new; end if;
  if not exists (select 1 from public.lessons l where l.course_id = new.course_id and l.id = new.lesson_id) then
    perform private.deny('Choose the sub-module where this belongs.');
  end if;
  return new;
end;
$$;
create trigger learning_materials_guard_place
  before insert or update on public.learning_materials
  for each row execute function private.guard_material_place();

-- An assessment of a whole module is open to whoever has that module.
create or replace function private.can_read_material(p_course_id text, p_lesson_id text, p_module_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_read_course_content(p_course_id, case when p_module_id is null then p_lesson_id else coalesce(
    (select l.id from public.lessons l where l.course_id = p_course_id and l.module_id = p_module_id order by l.sort_order nulls last, l.id limit 1), '-') end)
$$;

drop policy if exists learning_materials_select on public.learning_materials;
create policy learning_materials_select on public.learning_materials for select
  using (
    (publication_status = 'published'
      and (course_id is null
           or private.is_course_staff(course_id)
           or private.can_read_material(course_id, lesson_id, module_id)))
    or (select private.is_education_admin())
    or ((select private.is_educator())
        and (submitted_by_id = (select private.app_uid()) or private.educator_has_service(service_id)))
  );

-- As before, only the question who may take the quiz knows about modules now.
create or replace function public.submit_quiz(p_material_id text, p_answers jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me text := private.app_uid();
  m public.learning_materials%rowtype;
  key jsonb;
  q jsonb;
  k jsonb;
  pts numeric;
  chosen int;
  correct int;
  earned numeric := 0;
  total numeric := 0;
  max_pts numeric;
  pct numeric;
  letter text;
  review jsonb := '[]'::jsonb;
  clean_answers jsonb := '{}'::jsonb;
  existing public.submissions%rowtype;
  sub_id text;
  learner_name text;
  learner_email text;
  course_title text;
  answered int := 0;
  question_count int := 0;
begin
  if not private.is_signed_in() or not private.is_not_suspended() then
    perform private.deny('Please sign in to submit this quiz.');
  end if;

  select * into m from public.learning_materials where id = p_material_id;
  if not found or m.type <> 'quiz' or m.publication_status <> 'published'
     or jsonb_typeof(m.quiz_data -> 'questions') is distinct from 'array' then
    perform private.deny('This quiz is not available.');
  end if;
  if not private.has_active_enrolment(m.course_id)
     or not private.can_read_material(m.course_id, m.lesson_id, m.module_id) then
    perform private.deny('Enrol in this course (and unlock this unit) to take the quiz.');
  end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then
    perform private.deny('Please answer every question.');
  end if;

  select * into existing from public.submissions s
  where s.user_id = me and s.material_id = p_material_id
  order by s.submitted_at desc nulls last limit 1;
  if found and existing.grade_approval_status = 'approved' then
    perform private.deny('This quiz has already been graded and approved.');
  end if;

  select qk.questions into key from private.quiz_answer_keys qk where qk.material_id = p_material_id;

  for q in select value from jsonb_array_elements(m.quiz_data -> 'questions') loop
    question_count := question_count + 1;
    pts := coalesce(nullif((q ->> 'points')::numeric, 0), 10);
    total := total + pts;
    k := (select e from jsonb_array_elements(coalesce(key, '[]'::jsonb)) e where e ->> 'id' = q ->> 'id' limit 1);
    correct := (k ->> 'correctOptionIndex')::int;
    chosen := case when jsonb_typeof(p_answers -> (q ->> 'id')) = 'number'
                   then (p_answers ->> (q ->> 'id'))::int end;
    if chosen is not null then
      answered := answered + 1;
      clean_answers := clean_answers || jsonb_build_object(q ->> 'id', chosen);
    end if;
    if chosen is not null and correct is not null and chosen = correct then
      earned := earned + pts;
    end if;
    review := review || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'questionId', q -> 'id',
      'chosenIndex', chosen,
      'correctIndex', correct,
      'isCorrect', chosen is not null and correct is not null and chosen = correct,
      'explanation', k -> 'explanation',
      'points', pts
    )));
  end loop;

  if answered < question_count then
    perform private.deny('Please answer every question before submitting.');
  end if;

  max_pts := coalesce(nullif(m.total_points, 0), 100);
  pct := case when total > 0 then round(earned / total * 100) else 0 end;
  letter := private.grade_letter_for(pct);

  select coalesce(nullif(p.display_name, ''), p.email), p.email into learner_name, learner_email
  from public.profiles p where p.app_uid = me or p.id::text = me limit 1;
  select c.title into course_title from public.courses c where c.id = m.course_id;

  -- Tell guard_submission_update() this write comes from the marker.
  perform set_config('sportech.quiz_marking', 'on', true);

  sub_id := coalesce(existing.id,
    'sub_' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint || '_' || substr(md5(random()::text), 1, 5));

  insert into public.submissions as s (
    id, material_id, material_title, course_id, course_title, service_id,
    lesson_id, lesson_title, topic_id, topic_title, user_id, learner_name, learner_email,
    submission_type, submission_method, submitted_at, content, quiz_answers,
    status, score, max_score, percentage, grade_letter, feedback, created_at, updated_at)
  values (
    sub_id, m.id, m.title, m.course_id, coalesce(course_title, m.course_title), m.service_id,
    m.lesson_id, m.lesson_title, m.topic_id, m.topic_title, me,
    coalesce(learner_name, 'Enrolled Sportech Student'), coalesce(learner_email, ''),
    'quiz', 'interactive_quiz', now(),
    'Completed ' || answered || ' quiz questions. Score: ' || earned || '/' || max_pts,
    clean_answers, 'graded', earned, max_pts, pct, letter,
    'Automatic quiz evaluation: ' || earned || ' / ' || max_pts || ' points.', now(), now())
  on conflict (id) do update set
    submitted_at = excluded.submitted_at, content = excluded.content,
    quiz_answers = excluded.quiz_answers, status = 'graded', score = excluded.score,
    max_score = excluded.max_score, percentage = excluded.percentage,
    grade_letter = excluded.grade_letter, feedback = excluded.feedback,
    updated_at = excluded.updated_at;

  perform set_config('sportech.quiz_marking', '', true);

  return jsonb_build_object(
    'submissionId', sub_id, 'score', earned, 'maxScore', max_pts,
    'percentage', pct, 'gradeLetter', letter, 'review', review);
end;
$$;

create or replace function private.unit_assessments_submitted(
  p_user_id text, p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id
      and m.module_id is null
      and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
      and (m.is_gradable is true
           or m.type in ('assignment', 'quiz', 'test', 'project', 'question'))
      and (
        nullif(m.lesson_id, '') = p_lesson_id
        or (nullif(m.lesson_id, '') is null
            and p_lesson_id = (
              select l.id from public.lessons l
              where l.course_id = p_course_id
                and l.publication_status is distinct from 'draft'
              order by l.sort_order nulls last, l.id
              limit 1))
      )
      and not exists (
        select 1 from public.submissions s
        where s.material_id = m.id and s.user_id = p_user_id
      )
  );
$$;

-- Every published assessment of a whole module is handed in. A module that is gone asks for nothing.
create or replace function private.module_assessments_submitted(p_user_id text, p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id
      and m.module_id is not null
      and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
      and exists (select 1 from public.lessons l where l.course_id = p_course_id and l.module_id = m.module_id and l.publication_status is distinct from 'draft')
      and not exists (select 1 from public.submissions s where s.material_id = m.id and s.user_id = p_user_id)
  );
$$;

-- Is there anything to learn or to do in this part? Links and books alone are extra reading.
create or replace function private.lesson_has_content(p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lessons l
    where l.course_id = p_course_id and l.id = p_lesson_id and (
      btrim(coalesce(l.content, ''), E' \n\r\t') <> ''
      or exists (select 1 from unnest(array[l.videos, l.resources, l.exercises, l.quiz_questions]) list
                 where jsonb_typeof(list) = 'array' and list <> '[]'::jsonb)
      or jsonb_path_exists(l.topics, '$[*].content ? (@ like_regex "[^[:space:]]")')
      or jsonb_path_exists(l.topics, '$[*].subtopics[*].content ? (@ like_regex "[^[:space:]]")')
    )
  ) or exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id and m.lesson_id = p_lesson_id
      and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
  );
$$;

create or replace function private.guard_progress_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin()
     and private.admin_has_education_service(private.course_service_id(new.course_id)) then
    return new;
  end if;
  if new.completion_status = 'completed'
     and (tg_op = 'INSERT' or old.completion_status is distinct from 'completed') then
    if not private.lesson_has_content(new.course_id, new.lesson_id) then
      perform private.deny('The content of this part is coming soon. You can complete it when it is there.');
    end if;
    if not private.unit_assessments_submitted(new.user_id, new.course_id, new.lesson_id) then
      perform private.deny('Submit every assignment and quiz in this unit before marking it completed.');
    end if;
  end if;
  return new;
end;
$$;

-- As before, and every module assessment must be handed in too.
create or replace function private.guard_certificate_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.courses;
  total_units integer;
  completed_units integer;
  earned numeric;
  possible numeric;
  pct numeric;
  issued timestamptz;
  profile_name text;
  profile_email text;
  jwt_email text;
  meta jsonb;
  wanted text;
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin() and private.admin_has_education_service(new.service_id) then
    return new;
  end if;

  select * into c from public.courses where id = new.course_id;
  if not found then perform private.deny('Course not found.'); end if;

  if new.user_id is distinct from private.app_uid()
     or new.id is distinct from new.verification_id
     or new.service_id is distinct from c.service_id then
    perform private.deny('This certificate does not match your account and course.');
  end if;

  -- Real completion: every published unit has a completed progress record.
  select count(*) into total_units
  from public.lessons l
  where l.course_id = c.id and l.publication_status is distinct from 'draft';

  select count(distinct l.id) into completed_units
  from public.lessons l
  join public.progress p
    on p.course_id = l.course_id and p.lesson_id = l.id and p.user_id = new.user_id
  where l.course_id = c.id
    and l.publication_status is distinct from 'draft'
    and p.completion_status = 'completed';

  if total_units < 1 or completed_units < total_units then
    perform private.deny('A certificate is issued once every unit of the course is completed.');
  end if;
  if not private.module_assessments_submitted(new.user_id, c.id) then
    perform private.deny('Hand in the module assessments first. Then you can get the certificate.');
  end if;

  -- The name must be the learner's own.
  select btrim(pr.display_name), btrim(pr.email) into profile_name, profile_email
  from public.profiles pr where pr.id::text = new.user_id or pr.app_uid = new.user_id
  limit 1;
  jwt_email := btrim(coalesce(auth.jwt() ->> 'email', ''));
  select u.raw_user_meta_data into meta from auth.users u where u.id = auth.uid();
  wanted := upper(btrim(coalesce(new.recipient_name, '')));
  if wanted = '' or wanted not in (
       upper(coalesce(profile_name, '')), upper(coalesce(profile_email, '')), upper(jwt_email),
       upper(btrim(coalesce(meta ->> 'display_name', ''))),
       upper(btrim(coalesce(meta ->> 'full_name', ''))),
       upper(btrim(coalesce(meta ->> 'name', '')))) then
    perform private.deny('The name on a certificate must be the name or email on your account.');
  end if;

  begin
    issued := new.issued_at::timestamptz;
  exception when others then
    perform private.deny('The certificate issue date is not valid.');
  end;
  if issued > now() + interval '10 minutes' then
    perform private.deny('The certificate issue date cannot be in the future.');
  end if;

  -- Details come from the course and the checks above, not from the browser.
  new.course_title := coalesce(nullif(left(btrim(coalesce(c.title, '')), 200), ''), 'Sportech Course');
  new.category := nullif(left(btrim(coalesce(c.category, '')), 100), '');
  new.subcategory := nullif(left(btrim(coalesce(c.subcategory, '')), 120), '');
  new.sport_id := nullif(left(btrim(coalesce(c.sport_id, '')), 64), '');
  new.level := nullif(left(coalesce(c.level, ''), 40), '');
  new.duration := nullif(left(btrim(coalesce(c.duration, '')), 60), '');
  new.instructor_name := nullif(left(btrim(coalesce(c.instructor_name, '')), 120), '');
  new.instructor_role := nullif(left(btrim(coalesce(c.instructor_role, '')), 120), '');
  new.total_units_count := total_units;
  new.completed_units_count := completed_units;
  new.issued_by := 'system_completion';
  new.issued_by_uid := new.user_id;
  new.status := 'active';

  -- Score and grade from graded, approved submissions (same rule as the app).
  select coalesce(sum(coalesce(s.score, 0)), 0), coalesce(sum(coalesce(s.max_score, 0)), 0)
    into earned, possible
  from public.submissions s
  where s.user_id = new.user_id
    and s.course_id = c.id
    and s.status = 'graded'
    and (s.grade_approval_status is null or s.grade_approval_status = 'approved');

  if possible > 0 then
    pct := greatest(0, least(100, round(earned / possible * 100)));
    new.approved_score_percent := pct;
    new.approved_grade_letter := case
      when pct >= 85 then 'A'
      when pct >= 70 then 'B'
      when pct >= 55 then 'C'
      when pct >= 40 then 'D'
      else 'F'
    end;
  else
    new.approved_score_percent := null;
    new.approved_grade_letter := null;
  end if;

  return new;
end;
$$;

revoke all on function private.is_assessment(text, boolean), private.guard_material_place(), private.module_assessments_submitted(text, text),
  private.lesson_has_content(text, text), private.can_read_material(text, text, text) from public;
grant execute on function private.can_read_material(text, text, text) to anon, authenticated, service_role;
