-- Final examinations by year: the year in use, copying a year, and what a learner gets.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, grading_scheme, modules) values
 ('c-fy', 'ICT', 'ict-fy', 'code-academy', 'published', true, 0, 'full', '[{"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},{"id":"two","title":"Two","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values ('c-fy', 'a', 'A', 1, 'published', 'one', 'notes');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000005e1', 'learner45@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000005e3', 'teacher45@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000005e2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000005e1_c-fy', '00000000-0000-4000-8000-0000000005e1', 'c-fy', 'ICT', 'code-academy', 'active');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, module_id, lesson_id, total_points, content, publication_status, approval_status) values
 ('fy-a', 'c-fy', 'code-academy', 'Assignment', 'assignment', true, null, 'a', 20, 'x', 'published', 'approved'),
 ('fy-p', 'c-fy', 'code-academy', 'Project', 'project', true, 'one', null, 20, 'x', 'published', 'approved');
insert into public.submissions (id, material_id, course_id, service_id, user_id, status, score, max_score, attachment_scan_status)
 values ('s45', 'fy-a', 'c-fy', 'code-academy', '00000000-0000-4000-8000-0000000005e1', 'graded', 18, 20, 'pending_scan');
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000005e' || p || '","email":"' || case p when '2' then 'sportechinnovationsug@gmail.com' else 'x45@example.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.fill(p_year int, p_a int, p_b int, p_word text) returns void language sql as $$
 select public.save_final_question('c-fy', 'one', jsonb_build_object('year', p_year, 'section', 'A', 'question', p_word || ' short ' || n, 'options', '["right","wrong"]'::jsonb, 'correct', 0, 'note', 'KEYNOTE')) from generate_series(1, p_a) n;
 select public.save_final_question('c-fy', 'one', jsonb_build_object('year', p_year, 'section', 'B', 'question', p_word || ' long ' || n, 'note', 'GUIDE')) from generate_series(1, p_b) n; $$;
create function pg_temp.this_year() returns int language sql as $$ select extract(year from now() at time zone 'Africa/Kampala')::int $$;
update public.submissions set grade_approval_status = 'approved' where id = 's45';

-- Writing for a year
select pg_temp.me('2');
select throws_like($$ select public.save_final_question('c-fy', 'one', '{"year":2020,"section":"B","question":"Explain."}') $$, '%up to next year%', 'not for a year long ago');
select throws_like($$ select public.save_final_question('c-fy', 'one', '{"year":2099,"section":"B","question":"Explain."}') $$, '%up to next year%', 'nor far ahead');
select lives_ok($$ select pg_temp.fill(pg_temp.this_year(), 39, 8, 'First') $$, 'questions of this year');
select is(jsonb_array_length(public.final_questions('c-fy', 'one')), 47, 'without a year the list shows this year');
select is(jsonb_array_length(public.final_questions('c-fy', 'one', pg_temp.this_year() + 1)), 0, 'next year is empty');
select throws_like($$ select public.use_final_year('c-fy', 'one', pg_temp.this_year()) $$, '%40 short and 8 long%', 'a year with too few questions cannot be used');
select public.save_final_question('c-fy', 'one', jsonb_build_object('section', 'A', 'question', 'First short 40', 'options', '["right","wrong"]'::jsonb, 'correct', 0));
select is((select count(*)::int from jsonb_array_elements(public.final_questions('c-fy', 'one', pg_temp.this_year()))), 48, 'an old app without the year still saves into this year');
select pg_temp.boss();
select ok(not private.final_ready('c-fy', 'one'), 'closed until an administrator chooses the year');
select pg_temp.me('2');
select lives_ok($$ select public.use_final_year('c-fy', 'one', pg_temp.this_year()) $$, 'the year is chosen');
select is(public.final_question_counts('c-fy') -> 'one' ->> 'inUse', pg_temp.this_year()::text, 'and shown as in use');
select pg_temp.boss();
select ok(private.final_ready('c-fy', 'one'), 'now it is open');
select ok(not private.final_ready('c-fy', 'two'), 'another module is not');

-- Copying
select pg_temp.me('2');
select is(public.copy_final_year('c-fy', 'one', pg_temp.this_year(), pg_temp.this_year() + 1), 48, 'all questions are copied into next year');
select throws_like($$ select public.copy_final_year('c-fy', 'one', pg_temp.this_year(), pg_temp.this_year() + 1) $$, '%has questions already%', 'only once');
select throws_like($$ select public.copy_final_year('c-fy', 'two', pg_temp.this_year(), pg_temp.this_year() + 1) $$, '%no approved questions%', 'nothing to copy');
select is(public.final_question_counts('c-fy') -> 'one' -> 'years' -> 0 ->> 'a', '40', 'the newest year comes first, with its own numbers');
select is((select jsonb_agg(q -> 'question') from jsonb_array_elements(public.final_questions('c-fy', 'one', pg_temp.this_year() + 1)) q), (select jsonb_agg(q -> 'question') from jsonb_array_elements(public.final_questions('c-fy', 'one', pg_temp.this_year())) q), 'in the same order');

-- The learner
select pg_temp.me('1');
select throws_ok($$ select public.use_final_year('c-fy', 'one', 2027) $$, '42501', null, 'a learner chooses no year');
select throws_ok($$ select public.copy_final_year('c-fy', 'one', 2027, 2028) $$, '42501', null, 'and copies nothing');
select throws_ok($$ select public.final_questions('c-fy', 'one', 2027) $$, '42501', null, 'and reads no questions of any year');
select throws_ok($$ select * from private.final_years $$, '42501', null, 'the table is closed');
create temp table p1 as select public.start_final('c-fy', 'one') as j;
select is((select jsonb_array_length(j -> 'questions') from p1), 24, 'a paper of this year');
select pg_temp.me('2');
-- Next year gets ten other short questions.
select lives_ok($$ select pg_temp.fill(pg_temp.this_year() + 1, 10, 0, 'Second') $$, 'more questions for next year');
select lives_ok($$ select public.use_final_year('c-fy', 'one', pg_temp.this_year() + 1) $$, 'next year is put into use');
select pg_temp.me('1');
select is(public.start_final('c-fy', 'one') -> 'questions', (select j -> 'questions' from p1), 'a paper that was started keeps its questions');
select public.save_final((select (j ->> 'id')::uuid from p1), '{}', true);
select pg_temp.me('2');
select is(public.final_papers() -> 0 ->> 'examYear', pg_temp.this_year()::text, 'staff see the year of the paper');
select pg_temp.boss();
update private.final_papers set state = 'approved', marks = 5, approved_at = now();
select pg_temp.me('1');
create temp table p2 as select public.start_final('c-fy', 'one') as j;
select pg_temp.boss();
select is((select exam_year from private.final_papers where attempt = 2), pg_temp.this_year() + 1, 'the next paper is of the new year');
select is((select count(*)::int from p1, p2, jsonb_array_elements(p1.j -> 'questions') a, jsonb_array_elements(p2.j -> 'questions') b where a ->> 'question' = b ->> 'question'), 0, 'a copied question counts as the same question');
select is((select count(*)::int from p2, jsonb_array_elements(p2.j -> 'questions') q where not exists (select 1 from private.final_questions f where f.id::text = q ->> 'id' and f.exam_year = pg_temp.this_year() + 1)), 0, 'all its questions are of that year');
select ok((select j::text not like '%KEYNOTE%' and j::text not like '%GUIDE%' from p2), 'no answers in it');
select is((select marks from private.final_papers where attempt = 1), 5::numeric, 'the marks of the older year stay');
select pg_temp.me(null);
select throws_ok($$ select public.use_final_year('c-fy', 'one', 2027) $$, '42501', null, 'closed for visitors');
select * from finish();
rollback;
