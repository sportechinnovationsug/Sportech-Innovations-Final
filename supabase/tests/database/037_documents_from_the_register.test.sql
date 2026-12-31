-- Certificates of courses and transcripts are made by the database only; the public check tells little; who signs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(50);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-dr', 'ICT Diploma', 'ict-dr', 'code-academy', 'published', true, 0, '[
  {"id":"two","title":"Networks","code":"NC 121","year":"Year 1","semester":"Semester 2"},
  {"id":"one","title":"Computer Literacy","code":"NC 111","year":"Year 1","semester":"Semester 1"},
  {"id":"proj","title":"Project","year":"Year 2","semester":"Semester 1","direct":true}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values
 ('c-dr', 'a', 'Hardware', 1, 'published', 'one', 'notes'), ('c-dr', 'b', 'Software', 2, 'published', 'one', 'notes'),
 ('c-dr', 'c', 'Cables', 3, 'published', 'two', 'notes'), ('c-dr', 'p', 'Project', 4, 'published', 'proj', 'notes'), ('c-dr', 'd', 'Draft', 5, 'draft', 'one', '');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, lesson_id, module_id, publication_status, approval_status) values
 ('dr-one', 'c-dr', 'code-academy', 'Module test', 'test', true, null, 'one', 'published', 'approved'),
 ('dr-c', 'c-dr', 'code-academy', 'Cable quiz', 'quiz', true, 'c', null, 'published', 'approved');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003b1', 'learner37@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003b3', 'other37@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003b2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000003b1_c-dr', '00000000-0000-4000-8000-0000000003b1', 'c-dr', 'ICT Diploma', 'code-academy', 'active');
insert into public.profiles (id, app_uid, email, display_name, role) values ('00000000-0000-4000-8000-0000000003b1', '00000000-0000-4000-8000-0000000003b1', 'learner37@example.com', 'Nakato Sarah', 'learner') on conflict (id) do update set display_name = excluded.display_name;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003b' || p || '","email":"' || case p when '1' then 'learner37@example.com' when '3' then 'other37@example.com' else 'sportechinnovationsug@gmail.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.done(p text) returns void language sql as $$
 insert into public.progress (id, user_id, course_id, lesson_id, completion_status)
 values ('00000000-0000-4000-8000-0000000003b1_c-dr_' || p, '00000000-0000-4000-8000-0000000003b1', 'c-dr', p, 'completed') $$;
create function pg_temp.cert() returns text language sql as $$ select id from public.issue_course_certificate('c-dr') $$;
create function pg_temp.tr() returns text language sql as $$ select id from public.issue_transcript('c-dr') $$;

-- Too early.
select pg_temp.me(null);
select throws_ok($$ select pg_temp.cert() $$, '42501', null, 'a visitor gets no certificate');
select throws_ok($$ select pg_temp.tr() $$, '42501', null, 'and no transcript');
select pg_temp.me('3');
select throws_like($$ select pg_temp.cert() $$, '%enrol%', 'someone who is not enrolled gets none');
select pg_temp.me('1');
select throws_like($$ select pg_temp.cert() $$, '%Complete every part%', 'nothing finished yet');
select pg_temp.boss();
insert into public.submissions (id, material_id, course_id, user_id, status, score, max_score) values
 ('s37a', 'dr-one', 'c-dr', '00000000-0000-4000-8000-0000000003b1', 'graded', 90, 100);
insert into public.submissions (id, material_id, lesson_id, course_id, user_id, status, score, max_score) values
 ('s37c', 'dr-c', 'c', 'c-dr', '00000000-0000-4000-8000-0000000003b1', 'graded', 14, 20);
select pg_temp.me('1');
select pg_temp.done('a'), pg_temp.done('b'), pg_temp.done('c');
select throws_like($$ select pg_temp.tr() $$, '%Complete every part%', 'no transcript before the end of the course');
select pg_temp.done('p');
select pg_temp.boss();
update public.enrolments set access_scope = 'partial_units', paid_unit_ids = '["a"]' where course_id = 'c-dr';
select pg_temp.me('1');
select throws_like($$ select pg_temp.cert() $$, '%whole course%', 'the whole course must be paid');
select pg_temp.boss();
update public.enrolments set access_scope = 'full', paid_unit_ids = null where course_id = 'c-dr';
delete from public.submissions where id = 's37a';
select pg_temp.me('1');
select throws_like($$ select pg_temp.cert() $$, '%module assessment%', 'every module assessment is handed in first');
select pg_temp.boss();
insert into public.submissions (id, material_id, course_id, user_id, status, score, max_score) values
 ('s37a', 'dr-one', 'c-dr', '00000000-0000-4000-8000-0000000003b1', 'graded', 90, 100);

-- The transcript brings the certificate.
select pg_temp.me('1');
select matches(pg_temp.tr(), '^SPT-TRN-FUL-[A-Z0-9]{7}-[A-Z0-9]{12}$', 'finished: the transcript');
select is((select count(*)::int from public.certificates where course_id = 'c-dr' and module_id is null), 1, 'and the certificate with it');
select matches(pg_temp.cert(), '^SPT-COD-C[A-Z0-9]{7}-[A-Z0-9]{12}$', 'its number is random');
select is(pg_temp.cert(), (select id from public.certificates where course_id = 'c-dr'), 'asking again gives the same certificate');
select is(pg_temp.tr(), (select id from public.transcripts where scope_course_id = 'c-dr'), 'and the same transcript');
select results_eq($$ select recipient_name, course_title, status, total_units_count::int, approved_score_percent::int, approved_grade_letter from public.certificates where course_id = 'c-dr' $$,
 $$ values ('Nakato Sarah', 'ICT Diploma', 'active', 4, 80, 'A') $$, 'the words and the result come from the records');
select results_eq($$ select cgpa, award_class from public.certificates where course_id = 'c-dr' $$, $$ values (4.50::numeric, 'First Class (Distinction)') $$, 'the certificate has the CGPA and the class');
select ok((select issued_at::timestamptz between now() - interval '1 minute' and now() + interval '1 minute' from public.certificates where course_id = 'c-dr'), 'the date is that of today');
select results_eq($$ select cgpa, overall_average_percent, overall_grade_letter, graded_units_count::int, academic_standing from public.transcripts where scope_course_id = 'c-dr' $$,
 $$ values (4.50::numeric, 80::numeric, 'A', 2, 'First Class (Distinction)') $$, 'a module assessment counts: 90 and 70 give 80');
select results_eq($$ select m ->> 'number', m ->> 'title', m ->> 'percent', m ->> 'letter', jsonb_array_length(m -> 'parts') from public.transcripts t, jsonb_array_elements(t.courses -> 0 -> 'modules') m where scope_course_id = 'c-dr' $$,
 $$ values ('1', 'Computer Literacy', '90', 'A+', 2), ('2', 'Networks', '70', 'B', 1), ('3', 'Project', null, 'P', 0) $$, 'the modules in the order of the course');
select is((select courses -> 0 -> 'modules' -> 0 -> 'parts' -> 1 ->> 'number' from public.transcripts where scope_course_id = 'c-dr'), '1.2', 'with their parts');

-- Nobody writes one.
select throws_ok($$ insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title, service_id, status, issued_at, issued_by, security_fingerprint)
 values ('SPT-X', 'SPT-X', '00000000-0000-4000-8000-0000000003b1', 'X', 'c-dr', 'X', 'code-academy', 'active', '2020-01-01', 'system_completion', 'x') $$, '42501', null, 'a learner cannot write a certificate');
select pg_temp.me('2');
select throws_ok($$ insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title, service_id, status, issued_at, issued_by, security_fingerprint)
 values ('SPT-X', 'SPT-X', 'someone', 'X', 'c-dr', 'X', 'code-academy', 'active', '2020-01-01', 'admin', 'x') $$, '42501', null, 'an administrator neither');
select throws_ok($$ insert into public.transcripts select * from public.transcripts $$, '42501', null, 'nor a transcript');
select throws_like($$ update public.certificates set approved_score_percent = 100 where course_id = 'c-dr' $$, '%Only the status%', 'an administrator cannot change the marks');
select throws_like($$ update public.transcripts set cgpa = 4 where scope_course_id = 'c-dr' $$, '%Only the status%', 'nor those of a transcript');

-- Who signs.
select pg_temp.me('1');
select throws_ok($$ select public.save_certificate_signer(1, 'A Learner', 'Boss', 'data:image/png;base64,AAAA') $$, '42501', null, 'a learner cannot add a signature');
select pg_temp.me('2');
select lives_ok($$ select public.save_certificate_signer(1, 'Okello James', 'Director', 'data:image/png;base64,AAAA') $$, 'the administrator can');
select throws_ok($$ select public.save_certificate_signer(2, 'Okello James', 'Director', 'https://example.com/x.png') $$, '23514', null, 'only a picture that is drawn or chosen');
select pg_temp.me('1');
select is((select count(*)::int from public.certificate_signers), 0, 'a learner cannot read the list of signatures');
select is((select count(*)::int from public.document_signers((select id from public.certificates where course_id = 'c-dr'))), 0, 'this document has none yet');
select is((select cardinality(signer_ids) from public.issue_course_certificate('c-dr')), 1, 'opening it again adds the signature');
select is((select full_name from public.document_signers((select id from public.certificates where course_id = 'c-dr'))), 'Okello James', 'the owner of the document gets it');
select pg_temp.me('2');
select public.save_certificate_signer(1, 'Another Person', 'Director', 'data:image/png;base64,BBBB');
select pg_temp.me('1');
select pg_temp.cert();
select is((select full_name from public.document_signers((select id from public.certificates where course_id = 'c-dr'))), 'Okello James', 'a new signer does not sign an earlier document');
select pg_temp.boss();
create temp table n as select (select id from public.certificates where course_id = 'c-dr') cert, (select id from public.transcripts where scope_course_id = 'c-dr') tr; grant select on n to public;
select pg_temp.me('3');
select is((select count(*)::int from public.document_signers((select cert from n))), 0, 'another person gets no signature');

-- The public check.
select pg_temp.me(null);
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(public.check_document((select cert from n), 'qr_scan')) k), 'course,issuedAt,kind,name,number,serviceId,status', 'a visitor learns only what is needed');
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(public.check_document((select tr from n))) k), 'course,issuedAt,kind,name,number,serviceId,status', 'and no marks of a transcript');
select is(public.check_document('SPT-COD-CNOTHING-AAAA'), null, 'a wrong number gives nothing');
select throws_ok($$ insert into public.certificate_verifications (cert_id, id, outcome, verifier_type) select cert, 'x', 'active', 'qr_scan' from n $$, '42501', null, 'nobody writes in the list of checks');
select hasnt_function('public', 'get_public_transcript', 'the old check that gave everything is gone');
select pg_temp.me('3');
select throws_like($$ select public.set_document_marks_visible((select tr from n), true) $$, '%not found%', 'another person cannot show the marks');
select pg_temp.me('1');
select ok(public.set_document_marks_visible((select tr from n), true), 'the learner can');
select pg_temp.me(null);
select results_eq($$ select x ->> 'gpa', jsonb_array_length(x -> 'modules'), x -> 'modules' -> 0 ? 'parts' from public.check_document((select tr from n)) x $$, $$ values ('4.50', 3, false) $$, 'then the check shows the results of the modules');
select is(public.check_document((select cert from n)) ->> 'gpa', null, 'each document has its own choice');
select ok(public.check_document((select tr from n))::text not like '%percent%', 'but no percentages');
select ok(public.check_document((select tr from n)) -> 'modules' -> 0 ? 'letter', 'the grade of each module');
select pg_temp.me('1');
select ok(public.set_document_marks_visible((select cert from n), true), 'the same choice for the certificate');
select pg_temp.me(null);
select results_eq($$ select x ->> 'gpa', x ->> 'standing', x ? 'letter' or x ? 'percent' from public.check_document((select cert from n)) x $$, $$ values ('4.50', 'First Class (Distinction)', false) $$, 'then the check shows the class and the CGPA');
select pg_temp.boss();
select is((select count(*)::int from public.transcript_verifications where transcript_id = (select tr from n)), 1, 'many checks in one minute make one line');

-- A cancelled certificate.
select pg_temp.me('2');
select lives_ok($$ update public.certificates set status = 'revoked', revoked_reason = 'private reason', revoked_at = now() where course_id = 'c-dr' $$, 'the administrator cancels it');
select pg_temp.me(null);
select ok((select x ->> 'status' = 'revoked' and x ? 'revokedAt' and x::text not like '%private reason%' from public.check_document((select cert from n)) x), 'the check says so, without the reason');
select pg_temp.me('1');
select is((select status from public.issue_course_certificate('c-dr')), 'revoked', 'asking does not bring it back');
select throws_like($$ select pg_temp.tr() $$, '%cancelled%', 'and there is no transcript with a cancelled certificate');
reset role;
select * from finish();
rollback;
