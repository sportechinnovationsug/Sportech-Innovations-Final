-- Three tries for a quiz; the best counts; the right answers only at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values ('c-qt', 'Quiz course', 'qt', 'code-academy', 'published', true, 0, '[]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, content) values ('c-qt', 'a', 'A', 1, 'published', 'notes');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000004f1', 'learner44@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000004f2', 'other44@example.com', now(), '{"sportech_signup":{"adult":"yes"}}');
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, access_scope, paid_unit_ids) values
 ('00000000-0000-4000-8000-0000000004f1_c-qt', '00000000-0000-4000-8000-0000000004f1', 'c-qt', 'Quiz course', 'code-academy', 'active', 'full', '[]');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, lesson_id, total_points, content, publication_status, approval_status, quiz_data)
 select id, 'c-qt', 'code-academy', 'Quiz', 'quiz', true, 'a', 4, 'x', 'published', 'approved',
  '{"questions":[{"id":"q1","question":"1","options":["a","b","c"],"points":1,"correctOptionIndex":0,"explanation":"Reason one"},{"id":"q2","question":"2","options":["a","b","c"],"points":1,"correctOptionIndex":1,"explanation":"Reason two"},{"id":"q3","question":"3","options":["a","b","c"],"points":1,"correctOptionIndex":2,"explanation":"Reason three"},{"id":"q4","question":"4","options":["a","b","c"],"points":1,"correctOptionIndex":0,"explanation":"Reason four"}]}'::jsonb
 from unnest(array['qt-1', 'qt-2', 'qt-3']) id;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000004f' || p || '","email":"x44@example.com"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.go(p_quiz text, a int, b int, c int, d int) returns jsonb language sql as $$ select public.submit_quiz(p_quiz, jsonb_build_object('q1', a, 'q2', b, 'q3', c, 'q4', d)) $$;

select pg_temp.me(null);
select throws_ok($$ select public.my_quiz('qt-1') $$, '42501', null, 'closed for visitors');
select pg_temp.me('2');
select is(public.my_quiz('qt-1'), null, 'nothing for somebody who is not in the course');
select throws_like($$ select pg_temp.go('qt-1', 0, 0, 0, 0) $$, '%Enrol%', 'who cannot take it');

select pg_temp.me('1');
select is(public.my_quiz('qt-1'), '{"tries": 0, "triesLeft": 3, "isOpen": false}'::jsonb, 'three tries at the start');
select throws_like($$ select public.submit_quiz('qt-1', '{"q1":0}') $$, '%answer every question%', 'every question needs an answer');
select is(public.my_quiz('qt-1') -> 'tries', '0'::jsonb, 'and that is not a try');
create temp table r (n int, v jsonb); grant all on r to authenticated;
insert into r values (1, pg_temp.go('qt-1', 0, 1, 2, 2));
select results_eq($$ select v ->> 'score', v ->> 'tries', v ->> 'triesLeft', v ->> 'isOpen' from r where n = 1 $$, $$ values ('3', '1', '2', 'false') $$, 'first try: 3 of 4');
select is((select v #> '{review,3}' from r where n = 1), '{"points": 1, "isCorrect": false, "questionId": "q4", "chosenIndex": 2}'::jsonb, 'it says which question was wrong');
select ok((select v::text !~ 'correctIndex|Reason' from r where n = 1), 'but no right answers and no reasons');
select ok(public.my_quiz('qt-1')::text !~ 'correctIndex|Reason', 'also not when the quiz is opened again');
insert into r values (2, pg_temp.go('qt-1', 1, 1, 1, 1));
select is((select v ->> 'score' from r where n = 2), '1', 'second try: 1 of 4');
select is((select v #>> '{best,score}' from r where n = 2), '3', 'the best stays');
select results_eq($$ select score, percentage, quiz_answers ->> 'q4' from public.submissions where material_id = 'qt-1' $$, $$ values (3::numeric, 75::numeric, '2') $$, 'one saved result: the best');
select throws_like($$ update public.submissions set score = 4 where material_id = 'qt-1' $$, '%permission%', 'nobody changes their own score');
-- A row that the learner wrote does not open new tries.
insert into public.submissions (id, material_id, course_id, service_id, user_id, learner_name, learner_email, submission_type, submission_method, submitted_at, status)
 values ('fake-44', 'qt-1', 'c-qt', 'code-academy', '00000000-0000-4000-8000-0000000004f1', 'x', 'learner44@example.com', 'quiz', 'interactive_quiz', now() + interval '9 days', 'pending');
insert into r values (3, pg_temp.go('qt-1', 1, 1, 1, 0));
select results_eq($$ select v ->> 'score', v ->> 'tries', v ->> 'triesLeft', v ->> 'isOpen' from r where n = 3 $$, $$ values ('2', '3', '0', 'true') $$, 'third try');
select is((select v #> '{review,0}' from r where n = 3), '{"points": 1, "isCorrect": false, "questionId": "q1", "chosenIndex": 1, "explanation": "Reason one", "correctIndex": 0}'::jsonb, 'now the right answers and the reasons show');
select ok(public.my_quiz('qt-1')::text ~ 'Reason four', 'also later');
select throws_like($$ select pg_temp.go('qt-1', 0, 1, 2, 0) $$, '%three tries%', 'there is no fourth try');
select pg_temp.boss();
select is((select private.module_marks('00000000-0000-4000-8000-0000000004f1', 'c-qt', 'none') is not null), true, 'the sums still work');
select is((select max(score) from public.submissions where material_id = 'qt-1' and status = 'graded'), 3::numeric, 'the best counts');

select pg_temp.me('1');
insert into r values (4, pg_temp.go('qt-2', 0, 1, 2, 0));
select results_eq($$ select v ->> 'percentage', v ->> 'triesLeft', v ->> 'isOpen' from r where n = 4 $$, $$ values ('100', '0', 'true') $$, 'full marks at once');
select ok((select v::text ~ 'Reason one' from r where n = 4), 'show the reasons');
select throws_like($$ select pg_temp.go('qt-2', 0, 1, 2, 0) $$, '%full marks%', 'and need no second try');
insert into r values (5, pg_temp.go('qt-3', 1, 1, 1, 1)), (6, pg_temp.go('qt-3', 0, 1, 2, 2));
select is((select score from public.submissions where material_id = 'qt-3'), 3::numeric, 'a better try counts');
select is((select count(*)::int from public.submissions where material_id = 'qt-3'), 1, 'in the same row');

-- An administrator who deletes the result gives a new beginning.
select pg_temp.boss();
delete from public.submissions where material_id = 'qt-1';
select pg_temp.me('1');
select is(public.my_quiz('qt-1') -> 'triesLeft', '3'::jsonb, 'three tries again');
select is(pg_temp.go('qt-1', 0, 1, 1, 1) -> 'tries', '1'::jsonb, 'and the count begins at one');
select throws_ok($$ select * from private.quiz_tries $$, '42501', null, 'the tries are private');
select throws_ok($$ select private.mark_quiz('qt-1', '{}', true) $$, '42501', null, 'so is the marking');
select pg_temp.boss();
select ok((select relrowsecurity from pg_class where oid = 'private.quiz_tries'::regclass), 'with row level security');
select ok(pg_get_functiondef('private.delete_child(text)'::regprocedure) ~ 'quiz_tries', 'a deleted child leaves no tries');
select * from finish();
rollback;
