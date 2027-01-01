-- Three tries for a quiz (the owner's rule). The best result counts. After a try the learner sees which questions were wrong;
-- the right answers and the reasons follow after the third try, or after full marks.
-- Before, the right answers were shown after the first try, the quiz could be taken without end, and the newest result replaced a better one.

create table private.quiz_tries (
  user_id text not null,
  material_id text not null references public.learning_materials (id) on delete cascade,
  tries integer not null check (tries > 0),
  answers jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, material_id)
);
comment on column private.quiz_tries.answers is 'The answers of the last try.';
create index quiz_tries_material_idx on private.quiz_tries (material_id);
create trigger a_require_confirmed_age before insert on private.quiz_tries
  for each row execute function private.require_confirmed_age();
alter table private.quiz_tries enable row level security;
revoke all on private.quiz_tries from public, anon, authenticated;

-- A quiz that was taken before this rule counts as one try.
alter table private.quiz_tries disable trigger a_require_confirmed_age;
insert into private.quiz_tries (user_id, material_id, tries, answers)
  select distinct on (s.user_id, s.material_id) s.user_id, s.material_id, 1, coalesce(s.quiz_answers, '{}'::jsonb)
  from public.submissions s join public.learning_materials m on m.id = s.material_id
  where m.type = 'quiz' and s.status = 'graded' and s.submission_method = 'interactive_quiz'
  order by s.user_id, s.material_id, s.submitted_at desc nulls last;
alter table private.quiz_tries enable trigger a_require_confirmed_age;

-- Marks the answers. The right answers and the reasons are in it only when p_open.
create or replace function private.mark_quiz(p_material_id text, p_answers jsonb, p_open boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  with questions as (
    select q.v ->> 'id' as id, q.n, coalesce(nullif((q.v ->> 'points')::numeric, 0), 10) as points,
           case when jsonb_typeof(p_answers -> (q.v ->> 'id')) = 'number' then (p_answers ->> (q.v ->> 'id'))::numeric end as chosen,
           k.v as key
    from public.learning_materials m, jsonb_array_elements(m.quiz_data -> 'questions') with ordinality q(v, n)
    left join lateral (select e as v from private.quiz_answer_keys a, jsonb_array_elements(a.questions) e
                       where a.material_id = p_material_id and e ->> 'id' = q.v ->> 'id' limit 1) k on true
    where m.id = p_material_id
  ), marked as (
    select *, coalesce(chosen = (key ->> 'correctOptionIndex')::numeric, false) as is_right from questions
  )
  select jsonb_build_object('earned', coalesce(sum(points) filter (where is_right), 0), 'total', coalesce(sum(points), 0),
    'questions', count(*), 'answered', count(chosen),
    'answers', coalesce(jsonb_object_agg(id, chosen) filter (where chosen is not null), '{}'::jsonb),
    'review', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('questionId', id, 'chosenIndex', chosen, 'isCorrect', is_right, 'points', points,
      'correctIndex', case when p_open then key -> 'correctOptionIndex' end, 'explanation', case when p_open then key -> 'explanation' end)) order by n), '[]'::jsonb))
  from marked
$$;

-- The result of the last try, with the tries that are left and the best result.
create or replace function private.quiz_result(p_user_id text, p_material_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  t private.quiz_tries;
  s public.submissions;
  m public.learning_materials;
  r jsonb;
  is_open boolean;
  pct numeric;
begin
  select * into t from private.quiz_tries x where x.user_id = p_user_id and x.material_id = p_material_id;
  select * into s from public.submissions x where x.user_id = p_user_id and x.material_id = p_material_id and x.status = 'graded'
    order by x.score desc nulls last limit 1;
  -- When an administrator deleted the result, the learner begins again.
  if t.tries is null or s.id is null then return jsonb_build_object('tries', 0, 'triesLeft', 3, 'isOpen', false); end if;
  select * into m from public.learning_materials x where x.id = p_material_id;
  is_open := t.tries >= 3 or s.percentage >= 100;
  r := private.mark_quiz(p_material_id, t.answers, is_open);
  pct := case when (r ->> 'total')::numeric > 0 then round((r ->> 'earned')::numeric / (r ->> 'total')::numeric * 100) else 0 end;
  return jsonb_build_object('tries', t.tries, 'triesLeft', case when is_open then 0 else 3 - t.tries end, 'isOpen', is_open,
    'submissionId', s.id, 'score', r -> 'earned', 'maxScore', coalesce(nullif(m.total_points, 0), 100), 'percentage', pct, 'gradeLetter', private.grade_letter_for(pct),
    'best', jsonb_build_object('score', s.score, 'percentage', s.percentage, 'gradeLetter', s.grade_letter, 'submittedAt', s.submitted_at), 'review', r -> 'review');
end;
$$;

-- For the learner who opens a quiz.
create or replace function public.my_quiz(p_material_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  m public.learning_materials;
begin
  select * into m from public.learning_materials where id = p_material_id and type = 'quiz' and publication_status = 'published';
  if m.id is null or not private.is_signed_in() or not private.is_not_suspended() or not private.has_active_enrolment(m.course_id)
     or not private.can_read_material(m.course_id, m.lesson_id, m.module_id) then return null; end if;
  return private.quiz_result(private.app_uid(), p_material_id);
end;
$$;

-- As before, with three tries; a try that is not better changes nothing in the saved result.
create or replace function public.submit_quiz(p_material_id text, p_answers jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me text := private.app_uid();
  m public.learning_materials;
  s public.submissions;
  t private.quiz_tries;
  r jsonb;
  before integer;
  earned numeric;
  max_pts numeric;
  pct numeric;
  learner_name text;
  learner_email text;
  title text;
begin
  if not private.is_signed_in() or not private.is_not_suspended() then perform private.deny('Please sign in to submit this quiz.'); end if;
  select * into m from public.learning_materials where id = p_material_id;
  if not found or m.type <> 'quiz' or m.publication_status <> 'published' or jsonb_typeof(m.quiz_data -> 'questions') is distinct from 'array' then
    perform private.deny('This quiz is not available.');
  end if;
  if not private.has_active_enrolment(m.course_id) or not private.can_read_material(m.course_id, m.lesson_id, m.module_id) then
    perform private.deny('Enrol in this course (and unlock this unit) to take the quiz.');
  end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then perform private.deny('Please answer every question.'); end if;

  perform pg_advisory_xact_lock(hashtextextended('quiz:' || me || ':' || p_material_id, 0));
  select * into s from public.submissions x where x.user_id = me and x.material_id = p_material_id
    order by (x.status = 'graded') desc, x.score desc nulls last limit 1;
  if s.grade_approval_status = 'approved' then perform private.deny('This quiz has already been graded and approved.'); end if;
  select * into t from private.quiz_tries x where x.user_id = me and x.material_id = p_material_id;
  before := case when s.status = 'graded' then coalesce(t.tries, 0) else 0 end;
  if before > 0 and s.percentage >= 100 then perform private.deny('You have full marks in this quiz already.'); end if;
  if before >= 3 then perform private.deny('You have used your three tries. Your best result counts.'); end if;

  r := private.mark_quiz(p_material_id, p_answers, false);
  if (r ->> 'answered')::int < (r ->> 'questions')::int then perform private.deny('Please answer every question before submitting.'); end if;
  earned := (r ->> 'earned')::numeric;
  max_pts := coalesce(nullif(m.total_points, 0), 100);
  pct := case when (r ->> 'total')::numeric > 0 then round(earned / (r ->> 'total')::numeric * 100) else 0 end;

  insert into private.quiz_tries as q (user_id, material_id, tries, answers) values (me, p_material_id, before + 1, r -> 'answers')
    on conflict (user_id, material_id) do update set tries = excluded.tries, answers = excluded.answers, updated_at = now();

  if s.status is distinct from 'graded' or pct > coalesce(s.percentage, -1) then
    select coalesce(nullif(p.display_name, ''), p.email), p.email into learner_name, learner_email from public.profiles p where p.app_uid = me or p.id::text = me limit 1;
    select c.title into title from public.courses c where c.id = m.course_id;
    -- Tell guard_submission_update() this write comes from the marker.
    perform set_config('sportech.quiz_marking', 'on', true);
    insert into public.submissions (id, material_id, material_title, course_id, course_title, service_id, lesson_id, lesson_title, topic_id, topic_title, user_id, learner_name, learner_email,
      submission_type, submission_method, submitted_at, content, quiz_answers, status, score, max_score, percentage, grade_letter, feedback, created_at, updated_at)
    values (coalesce(s.id, 'sub_' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint || '_' || substr(md5(random()::text), 1, 5)),
      m.id, m.title, m.course_id, coalesce(title, m.course_title), m.service_id, m.lesson_id, m.lesson_title, m.topic_id, m.topic_title, me,
      coalesce(learner_name, 'Enrolled Sportech Student'), coalesce(learner_email, ''), 'quiz', 'interactive_quiz', now(),
      'Completed ' || (r ->> 'answered') || ' quiz questions. Score: ' || earned || '/' || max_pts, r -> 'answers', 'graded', earned, max_pts, pct, private.grade_letter_for(pct),
      'Automatic quiz evaluation: ' || earned || ' / ' || max_pts || ' points.', now(), now())
    on conflict (id) do update set submission_method = excluded.submission_method, submitted_at = excluded.submitted_at, content = excluded.content, quiz_answers = excluded.quiz_answers, status = 'graded', score = excluded.score,
      max_score = excluded.max_score, percentage = excluded.percentage, grade_letter = excluded.grade_letter, feedback = excluded.feedback, updated_at = excluded.updated_at;
    perform set_config('sportech.quiz_marking', '', true);
  end if;
  return private.quiz_result(me, p_material_id);
end;
$$;

-- As before, and the tries.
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
    delete from private.quiz_tries where user_id = r.child_app_uid;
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

revoke all on function private.mark_quiz(text, jsonb, boolean), private.quiz_result(text, text), private.delete_child(text) from public, anon, authenticated;
revoke all on function public.my_quiz(text), public.submit_quiz(text, jsonb) from public, anon;
grant execute on function public.my_quiz(text), public.submit_quiz(text, jsonb) to authenticated;
