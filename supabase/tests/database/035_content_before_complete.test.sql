-- First the lesson, then "complete"; and an assessment belongs to a sub-module or to a whole module.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-fin', 'ICT', 'ict-fin', 'code-academy', 'published', true, 0, '[
  {"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},
  {"id":"two","title":"Two","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content, topics, quiz_questions) values
 ('c-fin', 'f1', 'Empty', 1, 'published', 'one', '', '[{"id":"t","title":"Topic","content":" ","subtopics":[{"id":"s","title":"Sub","content":""}]}]', '[]'),
 ('c-fin', 'f2', 'Notes', 2, 'published', 'one', null, '[{"id":"t","title":"Topic","content":"","subtopics":[{"id":"s","title":"Sub","content":"Real notes"}]}]', null),
 ('c-fin', 'f3', 'Quiz only', 3, 'published', 'two', '', '[]', '[{"id":"q"}]'),
 ('c-fin', 'f4', 'Null', 4, 'published', 'two', null, null, null);
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('00000000-0000-4000-8000-0000000003f1', 'learner35@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'), ('00000000-0000-4000-8000-0000000003f2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000003f1_c-fin', '00000000-0000-4000-8000-0000000003f1', 'c-fin', 'ICT', 'code-academy', 'active');
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003f' || p || '","email":"' || case p when '1' then 'learner35@example.com' else 'sportechinnovationsug@gmail.com' end || '"}', true), set_config('role', 'authenticated', true); $$;
create function pg_temp.done(p text) returns void language sql as $$
 insert into public.progress (id, user_id, course_id, lesson_id, completion_status)
 values ('00000000-0000-4000-8000-0000000003f1_c-fin_' || p, '00000000-0000-4000-8000-0000000003f1', 'c-fin', p, 'completed')
 on conflict (id) do update set completion_status = 'completed' $$;
create function pg_temp.mat(p_id text, p_type text, p_lesson text, p_module text) returns void language sql as $$
 insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, lesson_id, module_id, publication_status, approval_status)
 values (p_id, 'c-fin', 'code-academy', p_id, p_type, p_type in ('assignment','quiz','test','project'), p_lesson, p_module, 'published', 'approved') $$;

select ok(not private.lesson_has_content('c-fin', 'f1'), 'titles and blank notes are not content');
select ok(private.lesson_has_content('c-fin', 'f2'), 'notes of a sub-topic are content');
select ok(private.lesson_has_content('c-fin', 'f3'), 'a quiz in the sub-module is content');
select ok(not private.lesson_has_content('c-fin', 'f4'), 'nothing at all is no content');

select pg_temp.me('1');
select throws_like($$ select pg_temp.done('f1') $$, '%coming soon%', 'an empty sub-module cannot be completed');
select lives_ok($$ insert into public.progress (id, user_id, course_id, lesson_id, completion_status) values ('00000000-0000-4000-8000-0000000003f1_c-fin_f1', '00000000-0000-4000-8000-0000000003f1', 'c-fin', 'f1', 'in_progress') $$, 'opening it is fine');
select throws_like($$ select pg_temp.done('f1') $$, '%coming soon%', 'nor by changing it later');
select lives_ok($$ select pg_temp.done('f2') $$, 'a sub-module with notes can be completed');

select pg_temp.me('2');
select throws_like($$ select pg_temp.mat('m-doc', 'document', null, null) $$, '%Choose the sub-module%', 'a reading needs a sub-module');
select throws_like($$ select pg_temp.mat('m-doc', 'document', 'nope', null) $$, '%Choose the sub-module%', 'one of this course');
select throws_like($$ select pg_temp.mat('m-doc', 'document', null, 'one') $$, '%Only an assessment%', 'a reading cannot cover a whole module');
select throws_like($$ select pg_temp.mat('m-test', 'test', null, 'nope') $$, '%module of this course%', 'the module must exist');
select throws_ok($$ select pg_temp.mat('m-test', 'test', 'f2', 'one') $$, '23514', null, 'an assessment has one place, not two');
select lives_ok($$ select pg_temp.mat('m-doc', 'document', 'f1', null) $$, 'a reading in a sub-module');
select lives_ok($$ select pg_temp.mat('m-test', 'test', null, 'one') $$, 'a test of a whole module');
select lives_ok($$ update public.learning_materials set title = 'New name' where id = 'm-test' $$, 'its name can change');

select pg_temp.me('1');
select lives_ok($$ select pg_temp.done('f1') $$, 'with a reading in it, the first sub-module can be completed; the module test does not hold it');
select is((select count(*)::int from public.learning_materials where id = 'm-test'), 1, 'a learner of a free course sees the module test');
select pg_temp.boss();
select ok(not private.module_assessments_submitted('00000000-0000-4000-8000-0000000003f1', 'c-fin'), 'the module test is still to do');
insert into public.submissions (id, material_id, course_id, user_id, status) values ('s-35', 'm-test', 'c-fin', '00000000-0000-4000-8000-0000000003f1', 'pending');
select ok(private.module_assessments_submitted('00000000-0000-4000-8000-0000000003f1', 'c-fin'), 'and then it is handed in');

-- Paid by module: the test of a module opens with that module.
update public.courses set is_free = false, price_ugx = 100000 where id = 'c-fin';
update public.enrolments set access_scope = 'partial_units', paid_unit_ids = '["f3"]' where course_id = 'c-fin';
select pg_temp.me('1');
select is((select count(*)::int from public.learning_materials where id = 'm-test'), 0, 'the test of a module that is not paid is hidden');
select pg_temp.boss();
update public.enrolments set paid_unit_ids = '["f2"]' where course_id = 'c-fin';
select pg_temp.me('1');
select is((select count(*)::int from public.learning_materials where id = 'm-test'), 1, 'and opens with the module');

-- The certificate.
select pg_temp.boss();
delete from public.submissions where id = 's-35';
delete from public.lessons where course_id = 'c-fin' and id in ('f3', 'f4');
update public.enrolments set access_scope = null, paid_unit_ids = null where course_id = 'c-fin';
create function pg_temp.cert() returns void language sql as $$ insert into public.certificates (id, verification_id, user_id, course_id, service_id, recipient_name, issued_at)
 values ('SPT-35-TEST', 'SPT-35-TEST', '00000000-0000-4000-8000-0000000003f1', 'c-fin', 'code-academy', 'learner35@example.com', now()::text) $$;
create function pg_temp.try_cert() returns text language plpgsql as $$ begin perform pg_temp.cert(); return ''; exception when others then return sqlerrm; end $$;
select pg_temp.me('1');
select throws_like($$ select pg_temp.cert() $$, '%module assessments%', 'no certificate before the module test');
select pg_temp.boss();
insert into public.submissions (id, material_id, course_id, user_id, status) values ('s-35', 'm-test', 'c-fin', '00000000-0000-4000-8000-0000000003f1', 'pending');
select pg_temp.me('1');
select unalike(coalesce((select pg_temp.try_cert()), ''), '%module assessments%', 'after it, that is no longer the reason');
reset role;
select * from finish();
rollback;
