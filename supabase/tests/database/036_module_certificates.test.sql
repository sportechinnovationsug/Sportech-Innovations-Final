-- A certificate for one finished module, on request. (Courses and transcripts: 037.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-mc', 'ICT', 'ict-mc', 'code-academy', 'published', true, 0, '[
  {"id":"one","title":"Computer Literacy","code":"NC 111","year":"Year 1","semester":"Semester 1"},
  {"id":"two","title":"Two","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values
 ('c-mc', 'a', 'A', 1, 'published', 'one', 'notes'), ('c-mc', 'b', 'B', 2, 'published', 'one', 'notes'),
 ('c-mc', 'c', 'C', 3, 'published', 'two', 'notes'), ('c-mc', 'd', 'Draft', 4, 'draft', 'one', '');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, lesson_id, module_id, publication_status, approval_status) values
 ('mc-test', 'c-mc', 'code-academy', 'Module test', 'test', true, null, 'one', 'published', 'approved');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003a1', 'learner36@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003a3', 'other36@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003a2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000003a1_c-mc', '00000000-0000-4000-8000-0000000003a1', 'c-mc', 'ICT', 'code-academy', 'active');
insert into public.profiles (id, app_uid, email, display_name, role) values ('00000000-0000-4000-8000-0000000003a1', '00000000-0000-4000-8000-0000000003a1', 'learner36@example.com', 'Nakato Sarah', 'learner') on conflict (id) do update set display_name = excluded.display_name;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003a' || p || '","email":"' || case p when '1' then 'learner36@example.com' when '3' then 'other36@example.com' else 'sportechinnovationsug@gmail.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.done(p text) returns void language sql as $$
 insert into public.progress (id, user_id, course_id, lesson_id, completion_status)
 values ('00000000-0000-4000-8000-0000000003a1_c-mc_' || p, '00000000-0000-4000-8000-0000000003a1', 'c-mc', p, 'completed') $$;
create function pg_temp.ask(p text default 'one') returns text language sql as $$ select id from public.issue_module_certificate('c-mc', p) $$;

select pg_temp.me(null);
select throws_ok($$ select pg_temp.ask() $$, '42501', null, 'a visitor cannot ask');
select pg_temp.me('3');
select throws_like($$ select pg_temp.ask() $$, '%enrol%', 'nor someone who is not enrolled');
select pg_temp.me('1');
select throws_like($$ select pg_temp.ask('nope') $$, '%not found%', 'the module must exist');
select throws_like($$ select pg_temp.ask() $$, '%Complete every part%', 'nothing finished yet');
select pg_temp.done('a');
select throws_like($$ select pg_temp.ask() $$, '%Complete every part%', 'one of two parts is not enough');
select pg_temp.done('b');
select throws_like($$ select pg_temp.ask() $$, '%module assessment%', 'the module assessment is needed too');
select pg_temp.boss();
insert into public.submissions (id, material_id, course_id, user_id, status) values ('s-36', 'mc-test', 'c-mc', '00000000-0000-4000-8000-0000000003a1', 'pending');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values ('c-mc', 'e', 'Empty', 5, 'published', 'one', '');
select pg_temp.me('1');
select throws_like($$ select pg_temp.ask() $$, '%content of this module%', 'a module with an empty part gives no certificate');
select pg_temp.boss();
delete from public.lessons where course_id = 'c-mc' and id = 'e';
select pg_temp.me('1');
select matches(pg_temp.ask(), '^SPT-COD-M[A-Z0-9]{7}-[A-Z0-9]{12}$', 'everything finished: the certificate is given');
select is(pg_temp.ask(), (select id from public.certificates where course_id = 'c-mc'), 'asking again gives the same one');
select is((select count(*)::int from public.certificates where course_id = 'c-mc'), 1, 'there is one');
select results_eq($$ select recipient_name, module_title, module_code, module_term, total_units_count::int, status, approved_score_percent from public.certificates where course_id = 'c-mc' $$,
 $$ values ('Nakato Sarah', 'Computer Literacy', 'NC 111', 'Year 1, Semester 1', 2, 'active', null::numeric) $$, 'its words come from the records');
select ok((select issued_at::timestamptz between now() - interval '1 minute' and now() + interval '1 minute' and length(security_fingerprint) = 32 from public.certificates where course_id = 'c-mc'), 'and so does the date');
select throws_like($$ select pg_temp.ask('two') $$, '%Complete every part%', 'another module is still to do');

select throws_ok($$ insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title, service_id, status, issued_at, issued_by, issued_by_uid, security_fingerprint, module_id, module_title)
 values ('SPT-COD-MFAKE111-AAAA', 'SPT-COD-MFAKE111-AAAA', '00000000-0000-4000-8000-0000000003a1', 'Nakato Sarah', 'c-mc', 'ICT', 'code-academy', 'active', now()::text, 'system_completion', '00000000-0000-4000-8000-0000000003a1', 'x', 'two', 'Two') $$, '42501', null, 'a learner cannot write one');
select pg_temp.me('2');
select throws_ok($$ insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title, service_id, status, issued_at, issued_by, issued_by_uid, security_fingerprint, module_id, module_title)
 values ('SPT-COD-MFAKE111-AAAA', 'SPT-COD-MFAKE111-AAAA', '00000000-0000-4000-8000-0000000003a1', 'Nakato Sarah', 'c-mc', 'ICT', 'code-academy', 'active', now()::text, 'admin', '00000000-0000-4000-8000-0000000003a2', 'x', 'two', 'Two') $$, '42501', null, 'not even an administrator');
select pg_temp.me('1');
update public.certificates set recipient_name = 'Someone Else' where course_id = 'c-mc';
select is((select recipient_name from public.certificates where course_id = 'c-mc'), 'Nakato Sarah', 'the learner cannot change the name');
select pg_temp.me(null);
select is((select count(*)::int from public.certificates where course_id = 'c-mc'), 0, 'a visitor cannot list certificates');
select pg_temp.boss();
create temp table cert as select id from public.certificates where course_id = 'c-mc'; grant select on cert to public;
select pg_temp.me(null);
select is(public.check_document((select id from cert)) ->> 'module', 'Computer Literacy', 'but can check one by its number');

-- A result that is approved later shows when the learner opens it again.
select pg_temp.boss();
update public.submissions set status = 'graded', score = 78, max_score = 100, grade_approval_status = 'approved' where id = 's-36';
select pg_temp.me('1');
select is((select approved_score_percent || approved_grade_letter from public.issue_module_certificate('c-mc', 'one')), '78B+', 'the newest result');
select ok((select cgpa is null and award_class is null from public.issue_module_certificate('c-mc', 'one')), 'a module has a grade, not a class');

-- Revoked stays revoked.
select pg_temp.boss();
update public.certificates set status = 'revoked' where course_id = 'c-mc';
select pg_temp.me('1');
select is((select status from public.issue_module_certificate('c-mc', 'one')), 'revoked', 'a revoked certificate does not come back by asking');
select pg_temp.boss();
update public.certificates set status = 'active' where course_id = 'c-mc';

-- Module by module: only a module that is paid.
update public.courses set is_free = false, price_ugx = 100000 where id = 'c-mc';
delete from public.certificates where course_id = 'c-mc';
update public.enrolments set access_scope = 'partial_units', paid_unit_ids = '["c"]' where course_id = 'c-mc';
select pg_temp.me('1');
select throws_like($$ select pg_temp.ask() $$, '%pay for it%', 'not for a module that is not paid');
select pg_temp.boss();
update public.enrolments set paid_unit_ids = '["a"]' where course_id = 'c-mc';
select pg_temp.me('1');
select ok(pg_temp.ask() is not null, 'a paid module gives its certificate');
select pg_temp.boss();
update public.enrolments set status = 'pending_payment', paid_unit_ids = null, access_scope = null where course_id = 'c-mc';
delete from public.certificates where course_id = 'c-mc';
select pg_temp.me('1');
select throws_like($$ select pg_temp.ask() $$, '%pay for it%', 'a request that is not confirmed gives nothing');

reset role;
select * from finish();
rollback;
