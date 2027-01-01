-- Grading: 20 coursework, 20 project, 60 final assessment; letters, points out of 5, GPA, CGPA and class.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);
select is(private.grade_letter_for(p), l, p || ' is ' || l) from (values (100, 'A+'), (90, 'A+'), (89.4, 'A'), (80, 'A'), (79.5, 'A'), (75, 'B+'), (74, 'B'), (65, 'C+'), (60, 'C'), (59, 'D'), (50, 'D'), (49.4, 'F')) x(p, l);
select is((select string_agg(private.grade_point_for(p)::text, ' ' order by p desc) from unnest(array[95, 85, 77, 72, 67, 62, 55, 30]::numeric[]) p), '5.0 5.0 4.5 4.0 3.5 3.0 2.0 0.0', 'the grade points');
select is(private.standing_for(p), s, 'class for ' || p) from (values (4.40, 'First Class (Distinction)'), (4.39, 'Second Class, Upper Division (Credit)'), (3.59, 'Second Class, Lower Division (Credit)'), (2.00, 'Pass'), (1.99, 'Completed')) x(p, s);

insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, grading_scheme, modules) values
 ('c-gr', 'ICT', 'ict-gr', 'code-academy', 'published', true, 0, 'full', '[
  {"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},
  {"id":"two","title":"Two","year":"Year 1","semester":"Semester 2","marking":"whole"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content, estimated_duration, exercises) values
 ('c-gr', 'a', 'A', 1, 'published', 'one', 'notes', '60 hours', '[{"id":"x1","topicId":"t1"},{"id":"x2","topicId":"t2"},{"id":"x3","topicId":"t1"},{"id":"x4"}]'),
 ('c-gr', 'b', 'B', 2, 'published', 'one', 'notes', '40 hours', null),
 ('c-gr', 'w', 'Training', 3, 'published', 'two', 'notes', '6 weeks', null);
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000003b1', 'learner39@example.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000003b1_c-gr', '00000000-0000-4000-8000-0000000003b1', 'c-gr', 'ICT', 'code-academy', 'active');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, lesson_id, module_id, topic_id, total_points, publication_status, approval_status)
 select x.id, 'c-gr', 'code-academy', x.id, x.type, true, x.lesson, x.module, x.topic, x.points, 'published', 'approved' from (values
 ('q1', 'quiz', 'a', null, 't1', 10), ('q2', 'quiz', 'a', null, 't2', 10), ('as1', 'assignment', 'a', null, 't1', 20), ('as2', 'assignment', 'b', null, null, 20),
 ('p1', 'project', null, 'one', null, 20), ('p2', 'project', null, 'one', null, 20),
 ('tr', 'project', 'w', null, null, 100)) x(id, type, lesson, module, topic, points);
create function pg_temp.mark(p_task text, p_score numeric, p_of numeric, p_status text default 'graded', p_ok text default null) returns void language sql as $$
 insert into public.submissions (id, material_id, course_id, lesson_id, user_id, status, score, max_score, percentage, grade_approval_status)
 values ('s39-' || p_task || '-' || (select count(*) from public.submissions where material_id = p_task), p_task, 'c-gr', null, '00000000-0000-4000-8000-0000000003b1', p_status, p_score, p_of, round(p_score / p_of * 100), p_ok) $$;
insert into private.final_years (course_id, module_id, exam_year) values ('c-gr', 'one', 2027);
insert into private.final_questions (course_id, module_id, exam_year, section, question, options, correct, is_approved)
 select 'c-gr', 'one', 2027, case when n <= 40 then 'A' else 'B' end, 'Question ' || n, case when n <= 40 then '["a","b"]'::jsonb end, case when n <= 40 then 0 end, true from generate_series(1, 48) n;
create function pg_temp.final(p_marks numeric, p_state text default 'approved') returns void language sql as $$
 insert into private.final_papers (user_id, learner_name, course_id, module_id, attempt, questions, ends_at, state, marks, approved_at)
 values ('00000000-0000-4000-8000-0000000003b1', 'L', 'c-gr', 'one', (select count(*) + 1 from private.final_papers), '[]', now(), p_state, p_marks, now()) $$;
create function pg_temp.m(p_key text) returns text language sql as $$ select private.module_marks('00000000-0000-4000-8000-0000000003b1', 'c-gr', 'one') ->> p_key $$;

select is(pg_temp.m('soFar'), '0.0', 'nothing handed in is no marks');
select is(pg_temp.m('isOpen'), 'false', 'the final assessment is closed');
select is(private.module_percent('00000000-0000-4000-8000-0000000003b1', 'c-gr', 'one'), null, 'and there is no result yet');

-- Quizzes 90% and 40%, so on average 65%. The exercises of the second topic do not count.
insert into public.progress (id, user_id, course_id, lesson_id, completion_status, completed_material_ids) values ('p39', '00000000-0000-4000-8000-0000000003b1', 'c-gr', 'a', 'in_progress', '["a:ex:x1","a:ex:x2","a:ex:x4"]');
select pg_temp.mark('q1', 9, 10); select pg_temp.mark('q2', 4, 10);
select is(private.module_marks('00000000-0000-4000-8000-0000000003b1', 'c-gr', 'one') -> 'lines' -> 'exercise' ->> 'marks', '2.0', 'two of four exercises count: x3 is not ticked, the quiz of x2 is below half');
select is(private.module_marks('00000000-0000-4000-8000-0000000003b1', 'c-gr', 'one') -> 'lines' -> 'quiz' ->> 'marks', '5.2', 'the quizzes give 65% of 8');
select pg_temp.mark('as1', 16, 20);
select is(pg_temp.m('coursework'), '10.4', 'one assignment of two: 40% of 8, so 5.2 + 3.2 + 2');
select pg_temp.mark('p1', 18, 20, 'graded', 'pending_approval');
select is(pg_temp.m('project'), null, 'marks that are not approved do not count');
select is(pg_temp.m('waits'), 'true', 'the module waits for them');
update public.submissions set grade_approval_status = 'approved' where material_id = 'p1';
select is(pg_temp.m('project'), '18.0', 'one chosen project is enough');
select is(pg_temp.m('soFar') || ' ' || pg_temp.m('isOpen'), '28.4 true', 'with 16 marks or more the final assessment is open');
select is(pg_temp.m('percent'), null, 'no result without the final assessment');
select pg_temp.final(20);
select is(pg_temp.m('final') || ' ' || pg_temp.m('percent'), '20.0 48', '20 of 60, together 48');
select is(private.not_passed('00000000-0000-4000-8000-0000000003b1', 'c-gr', 'one'), 'You have 48% in the module One. You need 50% to pass. Retake the module first.', 'below 50 is a retake');
select pg_temp.final(40, 'marked');
select is(pg_temp.m('percent'), null, 'a paper that waits for its marks holds the result back');
update private.final_papers set state = 'approved' where marks = 40;
select is(pg_temp.m('percent'), '68', 'the better result counts');
select is(private.not_passed('00000000-0000-4000-8000-0000000003b1', 'c-gr', 'one'), null, 'and the module is passed');
select is(private.not_passed('00000000-0000-4000-8000-0000000003b1', 'c-gr', null), 'The module Two is not fully marked yet.', 'the course needs every module');
select pg_temp.mark('tr', 82, 100);
select is((select r ->> 'gpa' from private.course_results('00000000-0000-4000-8000-0000000003b1', 'c-gr') r), '4.21', 'CGPA: (100 × 3.5 + 90 × 5) ÷ 190; training counts as 90 hours');
select is((select r -> 'terms' from private.course_results('00000000-0000-4000-8000-0000000003b1', 'c-gr') r), '[{"gpa": 3.50, "term": "Year 1, Semester 1"}, {"gpa": 5.00, "term": "Year 1, Semester 2"}]'::jsonb, 'the GPA of each semester');

update public.courses set grading_scheme = 'average' where id = 'c-gr';
select is(private.not_passed('00000000-0000-4000-8000-0000000003b1', 'c-gr', null), null, 'a course with the plain average has no such rule');
select is(has_function_privilege('authenticated', 'private.module_marks(text, text, text)', 'execute') or has_function_privilege('anon', 'public.issue_transcript(text)', 'execute'), false, 'nobody asks for the marks of another person');
select * from finish();
rollback;
