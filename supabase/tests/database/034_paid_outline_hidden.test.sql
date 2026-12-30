-- A paid course shows what is inside step by step: nothing before enrolment, then the paid modules and the next one.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-hid', 'ICT', 'ict-hid', 'code-academy', 'published', false, 100000, '[
  {"id":"late","title":"Late","year":"Year 1","semester":"Semester 2"},
  {"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},
  {"id":"two","title":"Two","year":"Year 1","semester":"Semester 1"}]');
insert into public.lessons (course_id, id, title, description, year, semester, sort_order, publication_status, module_id, content, topics) values
 ('c-hid', 'h1', 'One A', 'about', 'Year 1', 'Semester 1', 1, 'published', 'one', 'text', '[{"id":"t","title":"Topic one","content":"secret"}]'),
 ('c-hid', 'h2', 'One B', 'about', 'Year 1', 'Semester 1', 2, 'published', 'one', 'text', '[]'),
 ('c-hid', 'h3', 'Two A', 'about', 'Year 1', 'Semester 1', 3, 'published', 'two', 'text', '[{"id":"t","title":"Topic two","content":"secret"}]'),
 ('c-hid', 'h0', 'Late A', 'about', 'Year 1', 'Semester 2', 0, 'published', 'late', 'text', '[{"id":"t","title":"Topic late","content":"secret"}]'),
 ('c-hid', 'h5', 'Loose', 'about', 'Year 1', 'Semester 1', 5, 'published', null, 'text', '[]');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000003e1', 'learner34@example.com', now()), ('00000000-0000-4000-8000-0000000003e2', 'sportechinnovationsug@gmail.com', now()) on conflict do nothing;
create function pg_temp.names() returns text language sql as $$ select string_agg(coalesce(nullif(title, ''), '-'), ',' order by id) from public.get_course_lessons('c-hid') $$;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003e' || p || '","email":"' || case p when '1' then 'learner34@example.com' else 'sportechinnovationsug@gmail.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;

select pg_temp.me(null);
select is(pg_temp.names(), '-,-,-,-,-', 'a visitor sees no names');
select is((select count(*)::int from public.get_course_lessons('c-hid') where description is not null or topics is not null or estimated_duration <> ''), 0, 'and nothing else about the parts');
select is((select string_agg(module_id, ',' order by id) from public.get_course_lessons('c-hid') where module_id is not null), 'late,one,one,two', 'the places stay, so that the app can count and work out prices');
select pg_temp.me('1');
select is(pg_temp.names(), '-,-,-,-,-', 'nor does a learner who is not enrolled');

select pg_temp.boss();
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, access_scope, paid_unit_ids)
values ('00000000-0000-4000-8000-0000000003e1_c-hid', '00000000-0000-4000-8000-0000000003e1', 'c-hid', 'ICT', 'code-academy', 'pending_payment', null, null);
select pg_temp.me('1');
select is(pg_temp.names(), '-,-,-,-,-', 'a request that is not confirmed shows nothing');

select pg_temp.boss();
update public.enrolments set status = 'active', access_scope = 'partial_units', paid_unit_ids = '["h1"]' where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), '-,One A,One B,Two A,-', 'with module 1 the learner sees it and module 2');
select is((select content from public.get_course_lessons('c-hid') where id = 'h1'), 'text', 'module 1 is open');
select is((select content || coalesce(topics::text, '') !~ 'secret' and topics::text ~ 'Topic two' from public.get_course_lessons('c-hid') where id = 'h3'), true, 'module 2 shows its topics but not its lessons');

select pg_temp.boss();
update public.enrolments set paid_unit_ids = '["h1","h2","h3"]' where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), '-,One A,One B,Two A,Loose', 'then the part without a module, which comes last in its semester');
select pg_temp.boss();
update public.enrolments set paid_unit_ids = '["h1","h2","h3","h5"]' where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), 'Late A,One A,One B,Two A,Loose', 'then the module of the next semester');
select pg_temp.boss();
update public.enrolments set paid_unit_ids = '["h0"]' where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), 'Late A,One A,One B,-,-', 'a module bought out of order stays, and the first missing one is next');
select pg_temp.boss();
update public.enrolments set access_scope = 'full', paid_unit_ids = null where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), 'Late A,One A,One B,Two A,Loose', 'the whole course shows everything');
select pg_temp.boss();
update public.enrolments set status = 'cancelled' where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), '-,-,-,-,-', 'a learner who left sees nothing');
select throws_ok($$ select private.next_module_lessons('c-hid') $$, '42501', null, 'the helper cannot be called from outside');
select pg_temp.me('2');
select is(pg_temp.names(), 'Late A,One A,One B,Two A,Loose', 'the administrator sees everything');
select pg_temp.boss();
update public.courses set is_free = true where id = 'c-hid';
select pg_temp.me(null);
select is(pg_temp.names(), 'Late A,One A,One B,Two A,Loose', 'a free course shows everything');
select pg_temp.boss();
update public.courses set is_free = false, included_in_trial = true where id = 'c-hid';
select pg_temp.me(null);
select is(pg_temp.names(), '-,-,-,-,-', 'a trial course shows nothing before the trial is started');
select pg_temp.boss();
update public.courses set modules = null, included_in_trial = false where id = 'c-hid';
update public.enrolments set status = 'active', access_scope = 'partial_units', paid_unit_ids = '["h1"]' where course_id = 'c-hid';
select pg_temp.me('1');
select is(pg_temp.names(), '-,One A,One B,Two A,-', 'without a list of modules the next part in order shows');
reset role;
select * from finish();
rollback;
