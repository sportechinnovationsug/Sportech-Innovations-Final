-- Five projects for each module; the learner chooses one.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-pr', 'ICT', 'ict-pr', 'code-academy', 'published', true, 0, '[{"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},{"id":"two","title":"Two","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, sort_order, publication_status, module_id, content) values
 ('c-pr', 'a', 'A', 1, 'published', 'one', 'notes'), ('c-pr', 'b', 'B', 2, 'published', 'two', 'notes');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003c1', 'learner40@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003c3', 'other40@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003c4', 'noage40@example.com', now(), '{}'),
 ('00000000-0000-4000-8000-0000000003c2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 select u || '_c-pr', u, 'c-pr', 'ICT', 'code-academy', 'active' from unnest(array['00000000-0000-4000-8000-0000000003c1', '00000000-0000-4000-8000-0000000003c4']) u;
insert into public.progress (id, user_id, course_id, lesson_id, completion_status) values ('p40', '00000000-0000-4000-8000-0000000003c1', 'c-pr', 'a', 'completed');
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003c' || p || '","email":"' || case p when '2' then 'sportechinnovationsug@gmail.com' else 'x40@example.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.add(n int, p_module text default 'one') returns void language sql as $$
 insert into public.learning_materials (id, course_id, service_id, title, type, is_gradable, module_id, total_points, content, publication_status, approval_status)
 values ('pr-' || p_module || n, 'c-pr', 'code-academy', 'Project ' || n, 'project', true, p_module, 20, 'text', 'published', 'approved') $$;
create function pg_temp.hand_in(p text) returns void language sql as $$
 insert into public.submissions (id, material_id, course_id, user_id, status, max_score, attachment_scan_status) values ('s40-' || p, p, 'c-pr', '00000000-0000-4000-8000-0000000003c1', 'pending', 20, 'pending_scan') $$;

select pg_temp.me('2');
select pg_temp.add(n) from generate_series(1, 4) n;
select pg_temp.me('1');
select throws_like($$ select public.choose_project('pr-one1') $$, '%not ready yet%', 'with four projects nobody can choose');
select pg_temp.boss();
select is(private.module_certificate_problem('00000000-0000-4000-8000-0000000003c1', 'c-pr', 'one'), null, 'and the module does not wait for a project');
select pg_temp.me('2');
select lives_ok($$ select pg_temp.add(5) $$, 'an administrator enters the fifth');
select throws_like($$ select pg_temp.add(6) $$, '%already has its five projects%', 'a sixth is refused');
select lives_ok($$ select pg_temp.add(1, 'two') $$, 'another module has its own five');
select throws_like($$ update public.learning_materials set module_id = 'one' where id = 'pr-two1' $$, '%already has its five%', 'moving one in is refused too');
select pg_temp.me(null);
select throws_ok($$ select public.choose_project('pr-one1') $$, '42501', null, 'a visitor cannot choose');
select pg_temp.me('3');
select throws_like($$ select public.choose_project('pr-one1') $$, '%when the module is yours%', 'nor someone who is not enrolled');
select pg_temp.me('4');
select throws_like($$ select public.choose_project('pr-one1') $$, '%confirm your age%', 'the age comes first');
select pg_temp.me('1');
select throws_like($$ select pg_temp.hand_in('pr-one1') $$, '%Choose this project first%', 'nothing is handed in without a choice');
select lives_ok($$ select public.choose_project('pr-one1') $$, 'the learner chooses');
select lives_ok($$ select public.choose_project('pr-one3') $$, 'and changes the choice');
select is(public.my_project_choices(), array['pr-one3'], 'one choice for the module');
select throws_like($$ select pg_temp.hand_in('pr-one1') $$, '%Choose this project first%', 'another project cannot be handed in');
select throws_ok($$ select * from public.project_choices $$, '42501', null, 'the table itself is closed');
select pg_temp.boss();
select is(private.module_certificate_problem('00000000-0000-4000-8000-0000000003c1', 'c-pr', 'one'), 'Hand in every task and the module assessment first.', 'the project is needed for the certificate');
select pg_temp.me('1');
select lives_ok($$ select pg_temp.hand_in('pr-one3') $$, 'the chosen project is handed in');
select throws_like($$ select public.choose_project('pr-one1') $$, '%already handed in%', 'after that the choice stays');
select pg_temp.boss();
select is(private.module_certificate_problem('00000000-0000-4000-8000-0000000003c1', 'c-pr', 'one'), null, 'one project of the five is enough');
select pg_temp.me('2');
select throws_like($$ delete from public.learning_materials where id = 'pr-one3' $$, '%must stay%', 'a chosen project cannot be deleted');
select throws_like($$ update public.learning_materials set publication_status = 'draft' where id = 'pr-one3' $$, '%must stay%', 'nor hidden');
select lives_ok($$ update public.learning_materials set title = 'Better name' where id = 'pr-one3' $$, 'its text can change');
select lives_ok($$ delete from public.learning_materials where id = 'pr-one5' $$, 'a project that nobody chose can go');
select pg_temp.me('3');
select is((public.my_project_choices()), '{}'::text[], 'others see only their own choices');
select pg_temp.boss();
select is(private.module_assessments_submitted('00000000-0000-4000-8000-0000000003c1', 'c-pr'), true, 'a module with fewer than five asks for nothing');
select ok(pg_get_functiondef('private.delete_child(text)'::regprocedure) like '%project_choices%', 'the choice goes away with a child');
select lives_ok($$ delete from public.courses where id = 'c-pr' $$, 'a course can still be deleted');
select * from finish();
rollback;
