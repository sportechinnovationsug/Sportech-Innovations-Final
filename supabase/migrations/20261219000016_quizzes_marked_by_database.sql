-- =====================================================================
-- Quizzes are marked by the database (task 4.6)
-- ---------------------------------------------------------------------
-- Before: the learner's browser worked out the quiz score and saved it;
-- the database accepted any score (even without answering), and anyone
-- who could read a quiz could also read its correct answers.
-- Now:
--   * the correct answers and explanations are kept in a private table
--     (private.quiz_answer_keys) that only Education staff can read,
--     through public.get_quiz_answer_keys();
--   * public.submit_quiz() takes the learner's answers, marks them and
--     saves the graded submission; learners can no longer save a quiz
--     score themselves (insert or update);
--   * the answers are shown to the learner only in the result of their
--     own submission.
-- =====================================================================

create table if not exists private.quiz_answer_keys (
  material_id text primary key references public.learning_materials (id) on delete cascade,
  questions jsonb not null default '[]'::jsonb,   -- [{id, correctOptionIndex, explanation}]
  updated_at timestamptz not null default now()
);

-- Split the answers out of quiz_data on every save. Questions saved
-- without an answer keep the answer stored before (matched by id).
-- BEFORE strips them; AFTER stores them (the key row references the material).
create or replace function private.strip_quiz_answers_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  stripped jsonb := '[]'::jsonb;
  key jsonb := '[]'::jsonb;
  old_key jsonb;
  q jsonb;
  prev jsonb;
begin
  if new.quiz_data is null or jsonb_typeof(new.quiz_data -> 'questions') is distinct from 'array' then
    return new;
  end if;
  select k.questions into old_key from private.quiz_answer_keys k where k.material_id = new.id;
  for q in select value from jsonb_array_elements(new.quiz_data -> 'questions') loop
    if jsonb_typeof(q) is distinct from 'object' then continue; end if;
    prev := (select e from jsonb_array_elements(coalesce(old_key, '[]'::jsonb)) e where e ->> 'id' = q ->> 'id' limit 1);
    key := key || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'id', q -> 'id',
      'correctOptionIndex', coalesce(q -> 'correctOptionIndex', prev -> 'correctOptionIndex'),
      'explanation', coalesce(q -> 'explanation', prev -> 'explanation')
    )));
    stripped := stripped || jsonb_build_array(q - 'correctOptionIndex' - 'explanation');
  end loop;
  new.quiz_data := jsonb_set(new.quiz_data, '{questions}', stripped);
  -- Hand the key to the AFTER trigger for this row.
  perform set_config('sportech.quiz_key_' || md5(new.id), key::text, true);
  return new;
end;
$$;

create or replace function private.store_quiz_answers_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text := nullif(current_setting('sportech.quiz_key_' || md5(new.id), true), '');
begin
  if key is null then return null; end if;
  insert into private.quiz_answer_keys as k (material_id, questions, updated_at)
  values (new.id, key::jsonb, now())
  on conflict (material_id) do update set questions = excluded.questions, updated_at = now();
  perform set_config('sportech.quiz_key_' || md5(new.id), '', true);
  return null;
end;
$$;

drop trigger if exists learning_materials_strip_quiz_answers on public.learning_materials;
create trigger learning_materials_strip_quiz_answers
  before insert or update on public.learning_materials
  for each row execute function private.strip_quiz_answers_before();

drop trigger if exists learning_materials_store_quiz_answers on public.learning_materials;
create trigger learning_materials_store_quiz_answers
  after insert or update on public.learning_materials
  for each row execute function private.store_quiz_answers_after();

-- Move the answers of quizzes that already exist.
update public.learning_materials
set quiz_data = quiz_data
where jsonb_typeof(quiz_data -> 'questions') = 'array';

-- Education staff (admins of the academy, its educators) read the answers
-- of the quizzes they may edit or grade. Everyone else gets nothing.
create or replace function public.get_quiz_answer_keys(p_material_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(k.material_id, k.questions), '{}'::jsonb)
  from private.quiz_answer_keys k
  join public.learning_materials m on m.id = k.material_id
  where k.material_id = any(p_material_ids)
    and private.is_course_staff(m.course_id);
$$;

revoke all on function public.get_quiz_answer_keys(text[]) from public, anon;
grant execute on function public.get_quiz_answer_keys(text[]) to authenticated;

-- Mark a quiz and save the learner's graded submission.
-- p_answers: {"<questionId>": <chosen option index>, ...}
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
     or not private.can_read_course_content(m.course_id, m.lesson_id) then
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

revoke all on function public.submit_quiz(text, jsonb) from public, anon;
grant execute on function public.submit_quiz(text, jsonb) to authenticated;

-- Learners can no longer save a score: new submissions are 'pending' with
-- no marks (quizzes go through public.submit_quiz).
drop policy if exists submissions_insert on public.submissions;
create policy submissions_insert on public.submissions for insert
  with check (
    (select private.is_signed_in())
    and (select private.is_not_suspended())
    and user_id = (select private.app_uid())
    and private.has_active_enrolment(course_id)
    and coalesce(attachment_scan_status, 'pending_scan') in ('verified_clean', 'pending_scan')
    and grade_approval_status is null and grade_reviewed_by_id is null
    and grade_reviewed_by_name is null and grade_reviewed_at is null
    and grade_review_notes is null and graded_by is null
    and graded_by_name is null and graded_at is null
    and status = 'pending'
    and score is null and percentage is null and grade_letter is null and feedback is null
  );

-- Learner updates: only a pending (not graded) submission, marks unchanged.
create or replace function private.guard_submission_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.app_uid();
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  admin_ok boolean;
  educator_ok boolean;
  learner_ok boolean;
begin
  if private.is_trusted_backend() then return new; end if;
  -- Written by public.submit_quiz(), which marks the answers itself.
  if current_setting('sportech.quiz_marking', true) = 'on'
     and new.submission_method = 'interactive_quiz' and new.user_id = me then
    return new;
  end if;

  admin_ok := private.is_education_admin() and private.admin_has_education_service(old.service_id);

  educator_ok := private.educator_has_service(old.service_id)
    and new.grade_approval_status = 'pending_approval'
    and new.graded_by = me
    and new.user_id = old.user_id
    and new.course_id is not distinct from old.course_id
    and new.material_id is not distinct from old.material_id
    and new.grade_reviewed_by_id is not distinct from old.grade_reviewed_by_id
    and new.grade_reviewed_by_name is not distinct from old.grade_reviewed_by_name
    and new.grade_reviewed_at is not distinct from old.grade_reviewed_at
    and new.grade_review_notes is not distinct from old.grade_review_notes;

  learner_ok := old.user_id = me
    and private.is_not_suspended()
    and new.user_id = old.user_id
    and coalesce(old.grade_approval_status, '') <> 'approved'
    and (o -> 'course_id') is not distinct from (n -> 'course_id')
    and (o -> 'material_id') is not distinct from (n -> 'material_id')
    and (o -> 'grade_approval_status') is not distinct from (n -> 'grade_approval_status')
    and (o -> 'grade_reviewed_by_id') is not distinct from (n -> 'grade_reviewed_by_id')
    and (o -> 'grade_reviewed_by_name') is not distinct from (n -> 'grade_reviewed_by_name')
    and (o -> 'grade_reviewed_at') is not distinct from (n -> 'grade_reviewed_at')
    and (o -> 'grade_review_notes') is not distinct from (n -> 'grade_review_notes')
    and (o -> 'graded_by') is not distinct from (n -> 'graded_by')
    and (o -> 'graded_by_name') is not distinct from (n -> 'graded_by_name')
    and (o -> 'graded_at') is not distinct from (n -> 'graded_at')
    and coalesce(old.status, '') <> 'graded'
    and new.status = 'pending'
    and (o -> 'score') is not distinct from (n -> 'score')
    and (o -> 'max_score') is not distinct from (n -> 'max_score')
    and (o -> 'percentage') is not distinct from (n -> 'percentage')
    and (o -> 'grade_letter') is not distinct from (n -> 'grade_letter')
    and (o -> 'feedback') is not distinct from (n -> 'feedback');

  if not (admin_ok or educator_ok or learner_ok) then
    perform private.deny('You do not have permission to make this change to the submission.');
  end if;
  return new;
end;
$$;
