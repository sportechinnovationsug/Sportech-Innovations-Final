-- The page "My marks": only the learner's own approved marks, and what is still missing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, grading_scheme, modules) values
 ('c-mm', 'ICT', 'ict-mm', 'code-academy', 'published', false, 1000, 'full', '[{"id":"late","title":"Late","year":"Year 1","semester":"Semester 2"},{"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},{"id":"tr","title":"Training","year":"Year 1","semester":"Semester 2","marking":"training"}]'),
 ('c-av', 'Average', 'av-mm', 'code-academy', 'published', true, 0, 'average', '[{"id":"m","title":"M","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content, exercises, estimated_duration) values
 ('c-mm', 'a', 'A', 1, 'published', 'one', 'notes', '[{"id":"e1"},{"id":"e2"}]', '10 hours'), ('c-mm', 'l', 'L', 2, 'published', 'late', 'notes', null, '10 hours'),
 ('c-mm', 't', 'T', 3, 'published', 'tr', 'notes', null, '10 hours'), ('c-av', 'v', 'V', 1, 'published', 'm', 'notes', null, null);
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000004e1', 'learner43@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000004e3', 'other43@example.com', now(), '{"sportech_signup":{"adult":"yes"}}');
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, access_scope, paid_unit_ids) values
 ('00000000-0000-4000-8000-0000000004e1_c-mm', '00000000-0000-4000-8000-0000000004e1', 'c-mm', 'ICT', 'code-academy', 'active', 'partial_units', '["a","t"]'),
 ('00000000-0000-4000-8000-0000000004e1_c-av', '00000000-0000-4000-8000-0000000004e1', 'c-av', 'Average', 'code-academy', 'active', 'full', '[]');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, module_id, lesson_id, total_points, content, publication_status, approval_status) values
 ('mm-a', 'c-mm', 'code-academy', 'Assignment', 'assignment', true, null, 'a', 20, 'x', 'published', 'approved'),
 ('mm-q', 'c-mm', 'code-academy', 'Quiz', 'quiz', true, null, 'a', 10, 'x', 'published', 'approved'),
 ('mm-n', 'c-mm', 'code-academy', 'Notes', 'document', false, null, 'a', null, 'x', 'published', 'approved'),
 ('mm-d', 'c-mm', 'code-academy', 'Draft quiz', 'quiz', true, null, 'a', 10, 'x', 'draft', null),
 ('mm-p1', 'c-mm', 'code-academy', 'Project 1', 'project', true, 'one', null, 20, 'x', 'published', 'approved'),
 ('mm-p2', 'c-mm', 'code-academy', 'Project 2', 'project', true, 'one', null, 20, 'x', 'published', 'approved'),
 ('mm-l', 'c-mm', 'code-academy', 'Secret title', 'quiz', true, null, 'l', 10, 'x', 'published', 'approved'),
 ('mm-t', 'c-mm', 'code-academy', 'Training', 'project', true, 'tr', null, 100, 'x', 'published', 'approved'),
 ('av-a', 'c-av', 'code-academy', 'One', 'assignment', true, null, 'v', 10, 'x', 'published', 'approved'),
 ('av-b', 'c-av', 'code-academy', 'Two', 'assignment', true, null, 'v', 10, 'x', 'published', 'approved');
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000004e' || p || '","email":"x43@example.com"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.hand_in(p_m text, p_c text, p_score numeric, p_max numeric, p_ok text) returns void language sql as $$
  insert into public.submissions (id, material_id, course_id, service_id, user_id, status, score, max_score, percentage, grade_approval_status, attachment_scan_status)
  values ('s-' || p_m, p_m, p_c, 'code-academy', '00000000-0000-4000-8000-0000000004e1', case when p_score is null then 'pending' else 'graded' end, p_score, p_max, round(p_score / p_max * 100), p_ok, 'pending_scan') $$;

select pg_temp.me(null);
select throws_ok($$ select public.my_marks('c-mm') $$, '42501', null, 'closed for visitors');
select pg_temp.me('3');
select is(public.my_marks('c-mm'), null, 'nothing for somebody who is not in the course');

select pg_temp.me('1');
select is((select jsonb_agg(m ->> 'title') from jsonb_array_elements(public.my_marks('c-mm') -> 'modules') m), '["One", "Late", "Training"]'::jsonb, 'the modules stand in the order of the course');
select is((select jsonb_agg(m ->> 'id') from jsonb_array_elements(public.my_marks('c-mm') -> 'modules') m), '["one", "late", "tr"]'::jsonb, 'with the right id');
select is((select jsonb_agg(m ->> 'state') from jsonb_array_elements(public.my_marks('c-mm') -> 'modules') m), '["going", "closed", "going"]'::jsonb, 'a module that is not paid is closed');
select is(public.my_marks('c-mm') #> '{modules,0,todo}', '{"quiz": 1, "assignment": 1, "project": 1, "exercise": 2}'::jsonb, 'five projects are one task; notes and drafts are none');
select is(public.my_marks('c-mm') #> '{modules,1,todo}', '{}'::jsonb, 'a closed module does not say what is in it');
select ok(public.my_marks('c-mm') #> '{modules,1,marks}' is null, 'and has no marks');
select is(public.my_marks('c-mm') #>> '{modules,2,marking}', 'training', 'training is marked as one piece');
select ok(not public.my_marks('c-mm') ? 'gpa', 'no GPA before the first result');
select is(public.my_marks('c-mm') #> '{modules,0,finalReady}', 'false'::jsonb, 'the final assessment has no questions yet');

select pg_temp.boss();
select pg_temp.hand_in('mm-a', 'c-mm', 18, 20, 'pending_approval');
select pg_temp.hand_in('mm-q', 'c-mm', 9, 10, null);
select pg_temp.me('1');
select is(public.my_marks('c-mm') #> '{modules,0,waits}', '1'::jsonb, 'a mark that is not approved waits');
select is(public.my_marks('c-mm') #>> '{modules,0,marks,lines,assignment,marks}', '0.0', 'and is not shown');
select is(public.my_marks('c-mm') #>> '{modules,0,marks,lines,quiz,marks}', '7.2', 'the quiz counts');
select ok(public.my_marks('c-mm')::text not like '%18%' and public.my_marks('c-mm')::text not like '%Secret%', 'nothing else leaks');
select pg_temp.boss();
insert into private.final_years (course_id, module_id, exam_year) values ('c-mm', 'one', 2027);
insert into private.final_questions (course_id, module_id, exam_year, section, question, options, correct, is_approved)
 select 'c-mm', 'one', 2027, case when n <= 40 then 'A' else 'B' end, 'Question ' || n, case when n <= 40 then '["a","b"]'::jsonb end, case when n <= 40 then 0 end, true from generate_series(1, 48) n;
insert into private.final_papers (user_id, learner_name, course_id, module_id, attempt, state, questions, ends_at, marks, marks_a, talk_ok, approved_at)
 values ('00000000-0000-4000-8000-0000000004e1', 'L', 'c-mm', 'one', 1, 'approved', '[]', now(), 48, 18, true, now());
update public.submissions set grade_approval_status = 'approved' where id = 's-mm-a';
select pg_temp.me('1');
select is(public.my_marks('c-mm') #>> '{modules,0,percent}', '62', '7.2 + 7.2 + 0 + 48');
select is(public.my_marks('c-mm') #>> '{modules,0,state}', 'passed', 'passed');
select is(public.my_marks('c-mm') #>> '{gpa}', '3.00', 'the CGPA');
select is(public.my_marks('c-mm') #>> '{standing}', 'Second Class, Lower Division (Credit)', 'and the class');
select is(public.my_marks('c-mm') #>> '{terms,0,term}', 'Year 1, Semester 1', 'and the GPA of the semester');
select pg_temp.boss();
update private.final_papers set marks = 20 where course_id = 'c-mm';
select pg_temp.me('1');
select is(public.my_marks('c-mm') #>> '{modules,0,state}', 'retake', 'below 50 is a retake');

-- A course with the plain average
select pg_temp.boss();
select pg_temp.hand_in('av-a', 'c-av', 8, 10, null);
select pg_temp.me('1');
select is(public.my_marks('c-av') #>> '{modules,0,state}', 'going', 'one of two is marked: not finished yet');
select is(public.my_marks('c-av') #>> '{modules,0,percent}', '80', 'the average so far');
select pg_temp.boss();
select pg_temp.hand_in('av-b', 'c-av', 6, 10, null);
select pg_temp.me('1');
select is(public.my_marks('c-av') #>> '{modules,0,state}', 'passed', 'all work is marked');
select * from finish();
rollback;
