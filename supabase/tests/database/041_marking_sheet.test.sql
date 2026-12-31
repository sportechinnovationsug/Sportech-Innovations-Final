-- The marking sheet of a project, and marking guides that only staff can read.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-ms', 'ICT', 'ict-ms', 'code-academy', 'published', true, 0, '[{"id":"one","title":"One","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values ('c-ms', 'a', 'A', 1, 'published', 'one', 'notes');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003d1', 'learner41@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003d2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 values ('00000000-0000-4000-8000-0000000003d1_c-ms', '00000000-0000-4000-8000-0000000003d1', 'c-ms', 'ICT', 'code-academy', 'active');
insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, module_id, lesson_id, total_points, content, publication_status, approval_status) values
 ('ms-p', 'c-ms', 'code-academy', 'Project', 'project', true, 'one', null, 20, 'x', 'published', 'approved'),
 ('ms-a', 'c-ms', 'code-academy', 'Assignment', 'assignment', true, null, 'a', 20, 'x', 'published', 'approved');
insert into public.submissions (id, material_id, course_id, service_id, user_id, status, max_score, attachment_scan_status)
 select 's41-' || right(m, 1), m, 'c-ms', 'code-academy', '00000000-0000-4000-8000-0000000003d1', 'pending', 20, 'pending_scan' from unnest(array['ms-p', 'ms-a']) m;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003d' || p || '","email":"' || case p when '2' then 'sportechinnovationsug@gmail.com' else 'x41@example.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.sheet(a numeric, b numeric, c numeric, d numeric, e numeric, f numeric, late boolean default false) returns jsonb language sql as $$
 select jsonb_build_object('late', late, 'lines', jsonb_strip_nulls(jsonb_build_object('plan', jsonb_build_object('marks', a, 'comment', 'Clear steps'), 'skills', jsonb_build_object('marks', b), 'work', jsonb_build_object('marks', c),
  'proof', jsonb_build_object('marks', d), 'report', jsonb_build_object('marks', e), 'talk', jsonb_build_object('marks', f)))) $$;
create function pg_temp.mark(p_id text, p_score numeric, p_sheet jsonb, p_status text default 'graded') returns void language sql as $$
 update public.submissions set score = p_score, marking = p_sheet, status = p_status, grade_approval_status = 'approved' where id = p_id $$;

select is((select sum(private.marking_line('project', k)) from unnest(array['plan', 'skills', 'work', 'proof', 'report', 'talk']) k), 20::numeric, 'the lines give 20 marks');
select is(private.marking_total(pg_temp.sheet(2.5, 6, 3, 2, 1.5, 2), 20, true), 17::numeric, 'a sheet adds up');
select is(private.marking_total(pg_temp.sheet(2.5, 6, 3, 2, 1.5, 2, true), 20, true), 15::numeric, 'late takes 2 marks');
select is(private.marking_total(pg_temp.sheet(1, 0, 0, 0, 0, 0, true), 20, true), 0::numeric, 'never below nothing');
select is(private.marking_total(pg_temp.sheet(15, 35, 20, 10, 10, 10), 100, true), 100::numeric, 'a project of 100 marks has five times as many');
select throws_like($$ select private.marking_total(pg_temp.sheet(3.5, 0, 0, 0, 0, 0), 20, true) $$, '%more marks than%', 'not more than the line has');
select throws_like($$ select private.marking_total(pg_temp.sheet(-1, 0, 0, 0, 0, 0), 20, true) $$, '%more marks than%', 'not less than nothing');
select throws_like($$ select private.marking_total(pg_temp.sheet(1.3, 0, 0, 0, 0, 0), 20, true) $$, '%smaller than a half%', 'whole and half marks only');
select throws_like($$ select private.marking_total(pg_temp.sheet(1, null, 0, 0, 0, 0), 20, true) $$, '%every line%', 'every line has marks');
select throws_like($$ select private.marking_total('{"lines":{"bonus":{"marks":5}}}', 20, false) $$, '%not right%', 'no lines of your own');

select pg_temp.me('1');
select throws_like($$ update public.submissions set marking = pg_temp.sheet(3, 7, 4, 2, 2, 2) where id = 's41-p' $$, '%Only an educator%', 'a learner cannot fill in the sheet');
select throws_ok($$ insert into public.submissions (id, material_id, course_id, user_id, status, max_score, attachment_scan_status, marking)
 values ('s41-x', 'ms-a', 'c-ms', '00000000-0000-4000-8000-0000000003d1', 'pending', 20, 'pending_scan', '{"lines":{}}') $$, '42501', null, 'nor send one along');
select lives_ok($$ update public.submissions set content = 'new' where id = 's41-p' $$, 'the learner can still change the work');
select pg_temp.me('2');
select throws_like($$ select pg_temp.mark('s41-p', 15, null) $$, '%with the marking sheet%', 'a project is marked with the sheet');
select throws_like($$ select pg_temp.mark('s41-p', 20, pg_temp.sheet(2.5, 6, 3, 2, 1.5, 2)) $$, '%not the sum%', 'the marks are the sum');
select lives_ok($$ select pg_temp.mark('s41-p', 17, pg_temp.sheet(2.5, 6, 3, 2, 1.5, 2)) $$, 'an administrator marks the project');
select throws_like($$ update public.submissions set score = 20 where id = 's41-p' $$, '%not the sum%', 'the marks cannot change without the sheet');
select lives_ok($$ select pg_temp.mark('s41-p', 3, '{"lines":{"plan":{"marks":3}}}', 'revision_requested') $$, 'when changes are asked, lines may be empty');
select lives_ok($$ select pg_temp.mark('s41-a', 15, null) $$, 'other work is marked as before');

select lives_ok($$ select public.save_marking_guide('ms-p', ' Look for mail merge. ') $$, 'staff write a guide');
select is(public.get_marking_guides(array['ms-p', 'ms-a']), '{"ms-p": "Look for mail merge."}'::jsonb, 'and read it');
select pg_temp.me('1');
select is(public.get_marking_guides(array['ms-p']), '{}'::jsonb, 'a learner gets nothing');
select throws_ok($$ select public.save_marking_guide('ms-p', 'x') $$, '42501', null, 'and cannot write one');
select throws_ok($$ select * from private.marking_guides $$, '42501', null, 'the table is closed');
select pg_temp.me(null);
select throws_ok($$ select public.get_marking_guides(array['ms-p']) $$, '42501', null, 'closed for visitors');
select pg_temp.me('2');
select lives_ok($$ select public.save_marking_guide('ms-p', '') $$, 'an empty text takes it away');
select is(public.get_marking_guides(array['ms-p']), '{}'::jsonb, 'it is gone');
select pg_temp.boss();
select is((select count(*)::int from public.learning_materials m where to_jsonb(m)::text like '%mail merge%'), 0, 'a guide is never in the task itself');
select * from finish();
rollback;
