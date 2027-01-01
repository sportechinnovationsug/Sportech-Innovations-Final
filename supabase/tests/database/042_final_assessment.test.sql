-- The final assessment of a module, marks before approval, and the sheet of industrial training.
begin;
create extension if not exists pgtap with schema extensions;
select plan(60);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, grading_scheme, modules) values
 ('c-fi', 'ICT', 'ict-fi', 'code-academy', 'published', true, 0, 'full', '[{"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},{"id":"tr","title":"Training","year":"Year 1","semester":"Semester 1","marking":"training"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values ('c-fi', 'a', 'A', 1, 'published', 'one', 'notes'), ('c-fi', 't', 'T', 2, 'published', 'tr', 'notes');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003e1', 'learner42@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003e3', 'other42@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003e2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000003e1_c-fi', '00000000-0000-4000-8000-0000000003e1', 'c-fi', 'ICT', 'code-academy', 'active');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, module_id, lesson_id, total_points, content, publication_status, approval_status) values
 ('fi-a', 'c-fi', 'code-academy', 'Assignment', 'assignment', true, null, 'a', 20, 'x', 'published', 'approved'),
 ('fi-p', 'c-fi', 'code-academy', 'Project', 'project', true, 'one', null, 20, 'x', 'published', 'approved'),
 ('fi-t', 'c-fi', 'code-academy', 'Training', 'project', true, 'tr', null, 100, 'x', 'published', 'approved');
insert into public.submissions (id, material_id, course_id, service_id, user_id, status, max_score, attachment_scan_status)
 select 's42-' || right(m, 1), m, 'c-fi', 'code-academy', '00000000-0000-4000-8000-0000000003e1', 'pending', case when m = 'fi-t' then 100 else 20 end, 'pending_scan' from unnest(array['fi-a', 'fi-p', 'fi-t']) m;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003e' || p || '","email":"' || case p when '2' then 'sportechinnovationsug@gmail.com' else 'x42@example.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;

-- Marks before approval
select pg_temp.boss();
update public.submissions set status = 'graded', score = 18, percentage = 90, feedback = 'Secret', grade_approval_status = 'pending_approval', graded_by_name = 'E' where id = 's42-a';
select pg_temp.me('1');
select is((select count(*)::int from public.submissions where id = 's42-a'), 0, 'marks that wait for approval are not readable');
select results_eq($$ select id, status, score, feedback, grade_approval_status from public.my_waiting_submissions() $$, $$ values ('s42-a', 'graded', null::numeric, null::text, 'pending_approval') $$, 'the learner still sees that the work was handed in');
select is((select count(*)::int from public.submissions), 2, 'the rest of the own work is readable');
select pg_temp.me('2');
select is((select score from public.submissions where id = 's42-a'), 18::numeric, 'staff read the marks');
select pg_temp.boss();
update public.submissions set score = 4, percentage = 20, grade_approval_status = 'approved' where id = 's42-a';
select pg_temp.me('1');
select is((select score from public.submissions where id = 's42-a'), 4::numeric, 'after approval the learner reads them');
select is((select count(*)::int from public.my_waiting_submissions()), 0, 'and nothing waits');
select pg_temp.me(null);
select throws_ok($$ select * from public.my_waiting_submissions() $$, '42501', null, 'closed for visitors');

-- The questions
select pg_temp.me('1');
select throws_ok($$ select public.save_final_question('c-fi', 'one', '{"section":"B","question":"Explain."}') $$, '42501', null, 'a learner writes no questions');
select throws_ok($$ select public.final_questions('c-fi', 'one') $$, '42501', null, 'and reads none');
select is(public.final_question_counts('c-fi'), '{}'::jsonb, 'not even their number');
select throws_ok($$ select * from private.final_questions $$, '42501', null, 'the table is closed');
select is(public.my_finals('c-fi'), '[]'::jsonb, 'nothing to see before the questions are ready');
select pg_temp.me('2');
select throws_like($$ select public.save_final_question('c-fi', 'one', '{"section":"A","question":"Which one?","options":["a","b"],"correct":2}') $$, '%marked as right%', 'one answer must be right');
select throws_like($$ select public.save_final_question('c-fi', 'nope', '{"section":"B","question":"Explain."}') $$, '%module of this course%', 'the module must exist');
select lives_ok($$ select public.save_final_question('c-fi', 'one', jsonb_build_object('section', 'A', 'question', 'Short question ' || n, 'options', jsonb_build_array('right', 'wrong 1', 'wrong 2', 'wrong 3'), 'correct', 0, 'note', 'KEYNOTE')) from generate_series(1, 40) n $$, 'forty short questions');
select lives_ok($$ select public.save_final_question('c-fi', 'one', jsonb_build_object('section', 'B', 'question', 'Long question ' || n, 'note', 'GUIDE')) from generate_series(1, 8) n $$, 'eight long ones');
select ok(public.final_question_counts('c-fi') -> 'one' @> '{"a": 40, "b": 8, "waiting": 0, "inUse": null}'::jsonb, 'an administrator''s questions count at once');
select lives_ok($$ select public.use_final_year('c-fi', 'one', extract(year from now() at time zone 'Africa/Kampala')::int) $$, 'and the year is put into use');

-- Starting
select pg_temp.me('1');
select is(public.my_finals('c-fi') -> 0 ->> 'block', 'You need 16 of the 40 marks for coursework and project first.', 'with 4 marks it is closed');
select throws_like($$ select public.start_final('c-fi', 'one') $$, '%16 of the 40%', 'and cannot be started');
select pg_temp.boss();
update public.submissions set status = 'graded', score = 16, max_score = 20, grade_approval_status = 'approved', marking = '{"lines":{"plan":{"marks":3},"skills":{"marks":5},"work":{"marks":4},"proof":{"marks":2},"report":{"marks":1},"talk":{"marks":1}}}' where id = 's42-p';
select pg_temp.me('3');
select throws_like($$ select public.start_final('c-fi', 'one') $$, '%when the module is yours%', 'not without the course');
select pg_temp.me('1');
select is(public.my_finals('c-fi') -> 0 ->> 'block', null, 'with 20 marks it is open');
create temp table p1 as select public.start_final('c-fi', 'one') as j;
select is((select jsonb_array_length(j -> 'questions') from p1), 24, '20 short and 4 long questions');
select ok((select j::text not like '%KEYNOTE%' and j::text not like '%GUIDE%' and j::text not like '%"correct"%' from p1), 'without the right answers and the guides');
select ok((select (j ->> 'secondsLeft')::int between 7100 and 7200 from p1), 'two hours');
select is(public.start_final('c-fi', 'one') ->> 'id', (select j ->> 'id' from p1), 'starting again opens the same paper');
create temp table a1 as select jsonb_object_agg(q ->> 'id', case q ->> 'section' when 'B' then to_jsonb('My answer'::text) else (select to_jsonb(n - 1) from jsonb_array_elements_text(q -> 'options') with ordinality o(v, n) where v = case when i <= 15 then 'right' else 'wrong 1' end) end) as j
 from p1, jsonb_array_elements(p1.j -> 'questions') with ordinality x(q, i);
select lives_ok($$ select public.save_final((select (j ->> 'id')::uuid from p1), (select j || '{"other":1}' from a1)) $$, 'answers are saved on the way');
select is(jsonb_object_length_ok, 24, 'only answers to this paper are kept') from (select count(*)::int as jsonb_object_length_ok from jsonb_object_keys(public.start_final('c-fi', 'one') -> 'answers')) x;
select pg_temp.me('3');
select throws_ok($$ select public.save_final((select (j ->> 'id')::uuid from p1), '{}') $$, '42501', null, 'nobody writes in the paper of another person');
select pg_temp.me('1');
select is(public.save_final((select (j ->> 'id')::uuid from p1), (select j from a1), true) ->> 'state', 'handed_in', 'handed in');
select is(public.my_finals('c-fi') -> 0 -> 'papers' -> 0 ->> 'marksA', null, 'the marks of the short questions are not shown before approval');
select is(jsonb_array_length(public.my_finals('c-fi') -> 0 -> 'papers' -> 0 -> 'talk'), 2, 'two answers to explain');
select throws_like($$ select public.start_final('c-fi', 'one') $$, '%being marked%', 'no second paper meanwhile');
select throws_like($$ select public.send_final_talk((select (j ->> 'id')::uuid from p1), 'javascript:alert(1)') $$, '%https%', 'only a safe link');
select lives_ok($$ select public.send_final_talk((select (j ->> 'id')::uuid from p1), 'https://youtu.be/abcdef') $$, 'the video of the talk');
select throws_ok($$ select public.final_paper((select (j ->> 'id')::uuid from p1)) $$, '42501', null, 'a learner cannot open the paper as staff');
select is(public.final_papers(), '[]'::jsonb, 'nor the list');

-- Marking
select pg_temp.me('2');
select is(public.final_papers() -> 0 ->> 'marksA', '15', '15 of 20 are right');
create temp table l1 as select jsonb_object_agg(q ->> 'id', '{"marks": 2.5, "comment": "Good"}'::jsonb) as j from jsonb_array_elements(public.final_paper((select (j ->> 'id')::uuid from p1)) -> 'questions') q where q ->> 'section' = 'B';
select throws_like($$ select public.mark_final((select (j ->> 'id')::uuid from p1), '{}', true, null) $$, '%each of the long answers%', 'every long answer has marks');
select throws_like($$ select public.mark_final((select (j ->> 'id')::uuid from p1), (select replace(j::text, '2.5', '10.5')::jsonb from l1), true, null) $$, '%0 to 10%', 'not more than 10');
select throws_like($$ select public.mark_final((select (j ->> 'id')::uuid from p1), (select j from l1), null, null) $$, '%explained%', 'the talk is asked');
select lives_ok($$ select public.mark_final((select (j ->> 'id')::uuid from p1), (select j from l1), true, 'Well done') $$, 'an administrator marks');
select pg_temp.me('1');
select is(public.my_finals('c-fi') -> 0 -> 'papers' -> 0 ->> 'marks', '25.0', '15 and 4 times 2.5');
select is(public.my_finals('c-fi') -> 0 -> 'result' ->> 'percent', '45', 'the module: 20 and 25');
select ok(public.my_finals('c-fi')::text not like '%KEYNOTE%' and public.my_finals('c-fi')::text not like '%"correct"%', 'the right answers stay secret, because questions come again');

-- Trying again
create temp table p2 as select public.start_final('c-fi', 'one') as j;
select is((select count(*)::int from p1, p2, jsonb_array_elements(p1.j -> 'questions') a, jsonb_array_elements(p2.j -> 'questions') b where a ->> 'id' = b ->> 'id'), 0, 'a second paper has other questions');
select pg_temp.boss();
update private.final_papers set ends_at = now() - interval '3 minutes' where state = 'open';
select pg_temp.me('1');
select is(public.my_finals('c-fi') -> 0 -> 'papers' -> 0 ->> 'state', 'handed_in', 'when the time is over the paper is handed in');
select pg_temp.me('2');
select lives_ok($$ select public.mark_final((select (j ->> 'id')::uuid from p2), '{}', false, 'You could not explain your answers.') $$, 'without the talk a paper does not count');
select pg_temp.me('1');
select is(public.my_finals('c-fi') -> 0 -> 'result' ->> 'percent', '45', 'and the result stays');
select pg_temp.boss();
insert into private.final_papers (user_id, learner_name, course_id, module_id, attempt, questions, ends_at, state, marks, approved_at)
 select '00000000-0000-4000-8000-0000000003e1', 'L', 'c-fi', 'one', n, '[]', now(), 'approved', 10, now() from generate_series(3, 4) n;
select pg_temp.me('1');
select throws_like($$ select public.start_final('c-fi', 'one') $$, '%three results below 50%', 'after three low results the educator comes first');
select pg_temp.me('2');
select lives_ok($$ select public.permit_final((select (j ->> 'id')::uuid from p1)) $$, 'the educator opens a new try');
select pg_temp.boss();
update private.final_permits set given_at = now() + interval '1 second';
select is(private.final_block('00000000-0000-4000-8000-0000000003e1', 'c-fi', 'one'), null, 'and the learner can go on');
insert into private.final_papers (user_id, learner_name, course_id, module_id, attempt, questions, ends_at, state, marks, approved_at) values ('00000000-0000-4000-8000-0000000003e1', 'L', 'c-fi', 'one', 5, '[]', now(), 'approved', 33, now());
select is(private.final_block('00000000-0000-4000-8000-0000000003e1', 'c-fi', 'one'), null, 'a low pass (53) can be improved');
insert into private.final_papers (user_id, learner_name, course_id, module_id, attempt, questions, ends_at, state, marks, approved_at) values ('00000000-0000-4000-8000-0000000003e1', 'L', 'c-fi', 'one', 6, '[]', now(), 'approved', 30, now());
select matches(private.final_block('00000000-0000-4000-8000-0000000003e1', 'c-fi', 'one'), 'one extra try is used', 'but only once');
select is(private.module_percent('00000000-0000-4000-8000-0000000003e1', 'c-fi', 'one'), 53::numeric, 'the better paper counts');
select is((private.course_results('00000000-0000-4000-8000-0000000003e1', 'c-fi') -> 'modules' -> 0 ->> 'retaken'), 'true', 'the transcript knows that it was retaken');

-- Industrial training
select is((select sum(private.marking_line('training', k)) from unnest(array['attendance', 'time', 'discipline', 'initiative', 'performance', 'skills', 'report']) k), 100::numeric, 'the sheet of a training has 100 marks');
select throws_like($$ update public.submissions set status = 'graded', score = 100, marking = '{"lines":{"plan":{"marks":15},"skills":{"marks":35},"work":{"marks":20},"proof":{"marks":10},"report":{"marks":10},"talk":{"marks":10}}}' where id = 's42-t' $$, '%not the marking sheet of this module%', 'a training needs its own sheet');
select lives_ok($$ update public.submissions set status = 'graded', score = 82, marking = '{"kind":"training","lines":{"attendance":{"marks":9},"time":{"marks":9},"discipline":{"marks":9},"initiative":{"marks":8},"performance":{"marks":20},"skills":{"marks":15},"report":{"marks":12}}}' where id = 's42-t' $$, 'and is marked with it');
select ok(pg_get_functiondef('private.delete_child(text)'::regprocedure) like '%final_papers%', 'papers go away with a child');
select * from finish();
rollback;
