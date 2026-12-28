-- Sportech Fitness, piece F12: fitness tests and the own results.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(38);

create or replace function pg_temp.login(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', (select json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text from auth.users where email = p_email), true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  select ('00000000-0000-0000-0000-0000000009' || n)::uuid, e, now(), '{"sportech_signup":{"adult":"yes"}}'::jsonb
    from (values ('01', 'learner9@example.com'), ('02', 'shop9@example.com'), ('03', 'podcast9@example.com'), ('04', 'education9@example.com'), ('05', 'innovations9@example.com'), ('07', 'fitness9@example.com'), ('08', 'trainer9@example.com')) v(n, e);
insert into auth.users (id, email, email_confirmed_at) select '00000000-0000-0000-0000-000000000906', 'sportechinnovationsug@gmail.com', now()
  where not exists (select 1 from auth.users where email = 'sportechinnovationsug@gmail.com');
insert into public.profiles (id, app_uid, email, role, display_name)
  select id, id::text, email, 'learner', 'T' from auth.users where email like '%9@example.com' on conflict do nothing;
insert into public.admins (id, email, admin_tier, status, assigned_platforms)
  select id::text, email, 'admin', 'active', array['sportech-' || split_part(email, '9', 1)] from auth.users
   where email in ('shop9@example.com', 'podcast9@example.com', 'education9@example.com', 'innovations9@example.com', 'fitness9@example.com');


create temp table ids as select id, name from public.fitness_tests; grant all on ids to public;
create or replace function pg_temp.save(p_n text, p_test text, p_value numeric) returns void language sql volatile as $$
  select public.fitness_save_test_result(('cccccccc-0000-4000-8000-0000000000' || p_n)::uuid, (select id from ids where name = p_test), p_value) $$;
create or replace function pg_temp.mine() returns text language sql stable as $$
  select string_agg(test_name || ' ' || value || ' ' || measure, ', ' order by id) from public.fitness_test_results $$;

select is((select count(*)::int from public.fitness_tests where not is_shown and youtube_id is null and cardinality(steps) > 0 and cardinality(safety_tips) > 0), 5, 'five tests to start with, all hidden');

select pg_temp.login('fitness9@example.com');
select is((select count(*)::int from public.fitness_test_list()), 0, 'hidden tests are not in the list');
select throws_ok($$ update public.fitness_tests set is_shown = true where name = 'Plank' $$, '23514', null, 'not shown without a video');
select lives_ok($$ update public.fitness_tests set is_shown = true, youtube_id = 'dQw4w9WgXcQ' where name in ('Plank', 'Push-ups in 1 minute') $$, 'shown with a video');
select is((select string_agg(name, ',') from public.fitness_test_list()), 'Plank,Push-ups in 1 minute', 'then they are in the list');
select throws_ok($$ insert into public.fitness_tests (name, measure) values (' plank', 'hold') $$, '23505', null, 'no two tests with one name');
select throws_ok($$ insert into public.fitness_tests (name, measure, time_limit) values ('Odd', 'race', 60) $$, '23514', null, 'a race has no time limit');
select throws_ok($$ insert into public.fitness_tests (name, measure) values ('Odd', 'weight') $$, '23514', null, 'nor an unknown way of measuring');

select throws_ok($$ select pg_temp.save('01', 'Plank', 60) $$, '42501', null, 'no result without the health questions');
select public.finish_fitness_health(1);
select lives_ok($$ select pg_temp.save('01', 'Plank', 61.5) $$, 'a result is saved');
select lives_ok($$ select pg_temp.save('01', 'Plank', 61.5) $$, 'sent twice after a bad connection');
select lives_ok($$ select pg_temp.save('02', 'Push-ups in 1 minute', 0) $$, 'zero push-ups is a result too');
select is(pg_temp.mine(), 'Plank 61.50 hold, Push-ups in 1 minute 0.00 times', 'each counts once, with name and measure from the server');
select throws_ok($$ select pg_temp.save('03', 'Push-ups in 1 minute', 10.5) $$, '22023', null, 'no half push-ups');
select throws_ok($$ select pg_temp.save('03', 'Push-ups in 1 minute', -1) $$, '22023', null, 'not less than zero');
select throws_ok($$ select pg_temp.save('03', 'Plank', 0) $$, '22023', null, 'no time of zero');
select throws_ok($$ select pg_temp.save('03', 'Plank', 99999) $$, '22023', null, 'no impossible time');
select throws_ok($$ select pg_temp.save('03', 'Plank', 'NaN') $$, '22023', null, 'and only real numbers');
select throws_ok($$ select pg_temp.save('03', 'Plank', null) $$, '22023', null, 'and not nothing');
select throws_ok($$ select pg_temp.save('03', 'Other', 5) $$, 'P0002', null, 'only for a test that exists');
select throws_ok($$ select pg_temp.save(lpad(n::text, 2, '0'), 'Plank', 5) from generate_series(10, 60) n $$, '42501', null, 'not more than 30 results in a day');
select throws_ok($$ insert into public.fitness_test_results (id, user_id, test_name, measure, value) values (gen_random_uuid(), auth.uid(), 'x', 'hold', 1) $$, '42501', null, 'the table is not written directly');
select throws_ok($$ update public.fitness_test_results set value = 500 $$, '42501', null, 'nor changed');
select throws_ok($$ update public.fitness_tests set measure = 'race' where name = 'Plank' $$, '55006', null, 'with results, the way of measuring stays');
select throws_ok($$ update public.fitness_tests set time_limit = 120 where name like 'Push%' $$, '55006', null, 'and the time limit');
select lives_ok($$ update public.fitness_tests set name = 'Front plank' where name = 'Plank' $$, 'the name can change');

select pg_temp.login('sportechinnovationsug@gmail.com');
select is((select count(*)::int from public.fitness_test_results), 0, 'the owner does not see the results of others');
delete from public.fitness_test_results;
delete from public.fitness_tests where name = 'Front plank';
select pg_temp.login('fitness9@example.com');
select is(pg_temp.mine(), 'Plank 61.50 hold, Push-ups in 1 minute 0.00 times', 'nor deletes them, and they stay when a test is deleted');
delete from public.fitness_test_results where value = 0;
select is(pg_temp.mine(), 'Plank 61.50 hold', 'the person can delete an own result');

select pg_temp.login('learner9@example.com');
select is((select count(*)::int from public.fitness_tests) + (select count(*)::int from public.fitness_test_list()), 0, 'until Fitness opens, a learner sees no tests');
select throws_ok($$ select pg_temp.save('50', 'Sit-ups in 1 minute', 5) $$, '42501', null, 'and saves nothing');
select throws_ok($$ insert into public.fitness_tests (name, measure) values ('Mine', 'hold') $$, '42501', null, 'and adds no test');
select pg_temp.login('shop9@example.com');
select is((select count(*)::int from public.fitness_tests), 0, 'an administrator of another service sees none either');
select pg_temp.logout();
delete from auth.users where email = 'fitness9@example.com';
select is((select count(*)::int from public.fitness_test_results), 0, 'the results are deleted together with the account');
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.fitness_test_results $$, '42501', null, 'a visitor reads no results');
select throws_ok($$ select * from public.fitness_tests $$, '42501', null, 'and no tests');
select is((select count(*)::int from public.fitness_test_list()), 0, 'the list is empty for a visitor');
select throws_ok($$ select public.fitness_save_test_result(gen_random_uuid(), gen_random_uuid(), 1) $$, '42501', null, 'and a visitor saves nothing');

select * from finish();
rollback;
