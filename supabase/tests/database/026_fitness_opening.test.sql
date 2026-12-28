-- Sportech Fitness, piece F17c: what visitors and members see after the opening, and what stays closed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);
create or replace function pg_temp.login(p text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', (select json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text from auth.users where email = p), true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.visitor() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true); end $$;
create or replace function pg_temp.adult(p text, r text default 'learner') returns void language sql as $$
  with u as (insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values (p, now(), '{"sportech_signup":{"adult":"yes"}}') returning id, email)
  insert into public.profiles (id, app_uid, email, role) select id, id::text, email, r from u $$;
select pg_temp.adult('member@example.com');
delete from public.site_content where page_id = 'fitness';
insert into public.site_content (page_id, data) values ('fitness', '{"headline":"Welcome"}');
insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Squat', 'beginner', 'legs', 'none', 'dQw4w9WgXcQ', '{Down}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Rope', 'beginner', 'legs', 'none', 'aaaaaaaaaaa', '{Jump}', '{Stop}', true);
insert into public.fitness_programmes (id, name, summary, level, goal, audience, plan, price_ugx)
  select v.id::uuid, v.name, 'Text', 'beginner', 'general', 'everyone', '[{"id":"week-0001","days":[{"id":"day-00001","title":"","rest":false,"items":[{"id":"item-0001","exercise":"aaaaaaaa-0000-4000-8000-000000000001","sets":2,"kind":"reps","amount":10,"pause":60}]},{"id":"day-00002","title":"","rest":false,"items":[{"id":"item-0002","exercise":"aaaaaaaa-0000-4000-8000-000000000003","sets":2,"kind":"reps","amount":10,"pause":60}]}]}]', v.price
    from (values ('bbbbbbbb-0000-4000-8000-000000000001', 'Paid', 20000), ('bbbbbbbb-0000-4000-8000-000000000002', 'Free', 0),
                 ('bbbbbbbb-0000-4000-8000-000000000003', 'Hidden', 0), ('bbbbbbbb-0000-4000-8000-000000000004', 'Draft', 0)) v(id, name, price);
update public.fitness_programmes set status = 'approved' where name <> 'Draft';
update public.fitness_programmes set is_shown = true where name in ('Paid', 'Free');
create or replace function pg_temp.page(n text, v boolean default false) returns jsonb language sql as $$ select public.fitness_programme_page(('bbbbbbbb-0000-4000-8000-00000000000' || n)::uuid, v) $$;
create or replace function pg_temp.names() returns text language sql as $$ select coalesce(string_agg(name, ',' order by name), '') from public.fitness_programme_list() $$;
create or replace function pg_temp.train(n text, p_day text) returns void language sql volatile as $$ select public.fitness_finish_training(gen_random_uuid(), ('bbbbbbbb-0000-4000-8000-00000000000' || n)::uuid, p_day, 2, 60) $$;

-- A visitor
select pg_temp.visitor();
select is((select data ->> 'headline' from public.site_content where page_id = 'fitness'), 'Welcome', 'a visitor reads the Fitness page');
select throws_ok($$ insert into public.site_content (page_id) values ('fitness') $$, '42501', null, 'but cannot write it');
update public.site_content set data = '{"headline":"Hacked"}' where page_id = 'fitness';
select is((select data ->> 'headline' from public.site_content where page_id = 'fitness'), 'Welcome', 'or change it');
select is(pg_temp.names(), 'Free,Paid', 'the list has the shown programmes only');
select isnt(pg_temp.page('1'), null, 'a visitor opens a shown programme');
select is(pg_temp.page('1') ->> 'full', 'false', 'a paid one is not all open');
select is(pg_temp.page('1') -> 'exercises' -> 'aaaaaaaa-0000-4000-8000-000000000003' ->> 'youtube_id', null, 'and the video of a later day is not sent');
select is(pg_temp.page('1') -> 'exercises' -> 'aaaaaaaa-0000-4000-8000-000000000001' ->> 'youtube_id', 'dQw4w9WgXcQ', 'the first day is free to look at');
select is(pg_temp.page('3'), null, 'a hidden programme has no page');
select is(pg_temp.page('4'), null, 'nor one that nobody checked');
select throws_ok($$ select * from public.fitness_programmes $$, '42501', null, 'the tables stay closed: programmes');
select throws_ok($$ select * from public.fitness_exercises $$, '42501', null, 'exercises');
select throws_ok($$ select * from public.fitness_access $$, '42501', null, 'who paid');
select throws_ok($$ select * from public.fitness_trainings $$, '42501', null, 'trainings');
select throws_ok($$ select * from public.fitness_health_checks $$, '42501', null, 'health dates');
select throws_ok($$ select * from public.fitness_test_results $$, '42501', null, 'test results');
select throws_ok($$ select pg_temp.train('2', 'day-00001') $$, '42501', null, 'a visitor saves no training');
select is((select count(*)::int from public.fitness_test_list()), 0, 'tests without a video stay hidden');

-- A member
select pg_temp.login('member@example.com');
select is((select data ->> 'headline' from public.site_content where page_id = 'fitness'), 'Welcome', 'a member reads the page');
select is(pg_temp.names(), 'Free,Paid', 'and the shown programmes');
select is(pg_temp.page('1') ->> 'full', 'false', 'without paying, a paid one is not all open');
select is(pg_temp.page('2') ->> 'full', 'true', 'a free one is');
select throws_ok($$ select pg_temp.train('2', 'day-00001') $$, null, null, 'no training before the health questions');
select isnt(public.finish_fitness_health(1), null, 'a member answers them');
select lives_ok($$ select pg_temp.train('2', 'day-00001') $$, 'and trains');
select throws_ok($$ select pg_temp.train('1', 'day-00002') $$, '42501', null, 'but not a paid day');
select is((select count(*)::int from public.fitness_programmes) + (select count(*)::int from public.fitness_exercises), 0, 'the lists of the administrators stay closed');
update public.site_content set data = '{"headline":"Hacked"}' where page_id = 'fitness';
select is((select data ->> 'headline' from public.site_content where page_id = 'fitness'), 'Welcome', 'the page is not changed');
select throws_ok($$ select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'member@example.com') $$, '42501', null, 'nobody opens a programme for himself');
select is((select count(*)::int from public.fitness_access_list()), 0, 'nor sees who paid');

-- The one switch closes everything again
select set_config('role', 'postgres', true);
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select pg_temp.visitor();
select is((select count(*)::int from public.site_content where page_id = 'fitness'), 0, 'closed again: no page');
select is(pg_temp.names(), '', 'no programmes');
select pg_temp.login('member@example.com');
select is(pg_temp.page('2'), null, 'and no training for members');
select * from finish();
rollback;
