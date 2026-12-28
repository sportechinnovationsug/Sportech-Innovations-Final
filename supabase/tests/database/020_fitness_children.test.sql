-- Sportech Fitness, piece F14: under 18.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(33);
create or replace function pg_temp.login(p text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', (select json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text from auth.users where email = p), true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.server() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{"role":"service_role"}', true); end $$;
create or replace function pg_temp.d(p text) returns date language sql as $$ select ((now() at time zone 'Africa/Kampala')::date - p::interval)::date $$;
create or replace function pg_temp.adult(p text, r text default 'learner') returns void language sql as $$
  with u as (insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values (p, now(), '{"sportech_signup":{"adult":"yes"}}') returning id, email)
  insert into public.profiles (id, app_uid, email, role) select id, id::text, email, r from u $$;

create or replace function pg_temp.child(p text, p_parent text, p_age text default '14 years') returns text language plpgsql as $$
declare v_id text; v_uid uuid;
begin
  insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values (p, now(), '{}') returning id into v_uid;
  insert into public.profiles (id, app_uid, email, role) values (v_uid, v_uid::text, p, 'learner');
  insert into auth.sessions (user_id) values (v_uid);
  insert into public.parent_requests (parent_email, status, parent_user_id, parent_name, parent_phone, relationship, child_name, child_birth_date, child_email, consent_version, consented_at, valid_until, decided_at, phoned)
  select p_parent, 'approved', u.id, 'Grace Akello', '+256700000000', 'parent', 'Okello', pg_temp.d(p_age), p, 'v1', now(), now() + interval '1 year', now(), true
    from auth.users u where u.email = p_parent returning id into v_id;
  return v_id;
end $$;
create or replace function pg_temp.uid(p text) returns text language sql security definer as $$ select id::text from auth.users where email = p $$;
select pg_temp.adult('mother@example.com'); select pg_temp.adult('stranger@example.com');
select pg_temp.adult('sportechinnovationsug@gmail.com', 'admin');
insert into public.courses (id, title, service_id, publication_status, is_free, price_ugx) values ('f1', 'Free', 'code-academy', 'published', true, 0), ('f2', 'Free 2', 'code-academy', 'published', true, 0);
select set_config('t.son', pg_temp.child('son@example.com', 'mother@example.com'), true);
select set_config('t.sonid', pg_temp.uid('son@example.com'), true);


insert into public.fitness_tests (id, name, measure, steps, safety_tips, youtube_id, is_shown) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'Child test', 'times', '{a}', '{b}', 'aaaaaaaaaaa', true);
create or replace function pg_temp.save() returns void language sql volatile as $$ select public.fitness_save_test_result(gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-00000000000a', 5) $$;
create or replace function pg_temp.dates() returns int language sql security definer as $$ select count(*)::int from public.fitness_health_checks $$;

-- Before Fitness opens
select pg_temp.login('mother@example.com');
select is((select count(*)::int from public.my_children_fitness()), 0, 'until Fitness opens, a parent sees nothing of it');
select throws_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 1) $$, '42501', null, 'and cannot answer the questions');

-- From here on as if Fitness were open (this test changes nothing for good)
select pg_temp.server();
create or replace function private.can_see_fitness() returns boolean language sql stable security definer set search_path = '' as $$ select true $$;

select pg_temp.login('son@example.com');
select is(public.my_fitness_health_date(), null, 'the child has no date yet');
select throws_like($$ select public.finish_fitness_health(1) $$, '%parent or guardian%', 'the child cannot answer itself');
select throws_ok($$ select pg_temp.save() $$, '42501', null, 'and saves no result');
select throws_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 1) $$, '42501', null, 'nor by the way of the parent');
select is((select count(*)::int from public.my_children_fitness()), 0, 'and sees no children');

select pg_temp.login('stranger@example.com');
select throws_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 1) $$, '42501', null, 'another adult cannot answer');
select throws_ok($$ select public.stop_child_fitness(current_setting('t.son')) $$, '42501', null, 'or stop');
select is((select count(*)::int from public.my_children_fitness()), 0, 'or see the child');
select pg_temp.login('sportechinnovationsug@gmail.com');
select throws_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 1) $$, '42501', null, 'not even the owner');

select pg_temp.login('mother@example.com');
select results_eq($$ select health_date, trainings, last_training from public.my_children_fitness() $$, $$ values (null::timestamptz, 0, null::timestamptz) $$, 'the parent sees the child without a date');
select throws_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 0) $$, '55000', null, 'an old set of questions is refused');
select throws_ok($$ select public.finish_child_fitness_health('nothing', 1) $$, '42501', null, 'nor a child that does not exist');
select lives_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 1) $$, 'the parent answers');
select ok((select health_date is not null from public.my_children_fitness()), 'and sees the date');
select is(public.my_fitness_health_date(), null, 'which is not a date for the parent');

select pg_temp.login('son@example.com');
select ok(public.my_fitness_health_date() is not null, 'the child may train now');
select lives_ok($$ select pg_temp.save() $$, 'and save a test result');
select pg_temp.server();
insert into public.fitness_trainings select * from (select (jsonb_populate_record(null::public.fitness_trainings, jsonb_build_object('id', gen_random_uuid(), 'user_id', current_setting('t.sonid'), 'programme_name', 'P', 'day_id', 'day-00001', 'week_no', 1, 'day_no', 1, 'sets_done', 3, 'sets_total', 3, 'seconds', 60, 'finished_at', now()))).*) x;
select pg_temp.login('mother@example.com');
select results_eq($$ select trainings, last_training is not null from public.my_children_fitness() $$, $$ values (1, true) $$, 'the parent sees how many trainings are finished');
select is((select count(*)::int from public.fitness_trainings) + (select count(*)::int from public.fitness_test_results), 0, 'but not the trainings and results themselves');

select lives_ok($$ select public.stop_child_fitness(current_setting('t.son')) $$, 'the parent stops Fitness');
select lives_ok($$ select public.stop_child_fitness(current_setting('t.son')) $$, 'twice does no harm');
select pg_temp.login('son@example.com');
select is(public.my_fitness_health_date(), null, 'then the child must wait again');
select throws_ok($$ select pg_temp.save() $$, '42501', null, 'and saves nothing');
select is((select count(*)::int from public.fitness_test_results), 1, 'what was there before stays');
select pg_temp.server();
select is((select string_agg(e ->> 'what', ',') from public.parent_requests r, jsonb_array_elements(r.consent_log) e where e ->> 'what' like 'fitness%'), 'fitness allowed,fitness stopped', 'both steps are in the log of the permission');

-- The permission ends
select pg_temp.login('mother@example.com');
select public.finish_child_fitness_health(current_setting('t.son'), 1);
select public.close_child_account(current_setting('t.son'));
select is((select count(*)::int from public.my_children_fitness()), 0, 'a closed account is not in the list');
select throws_ok($$ select public.finish_child_fitness_health(current_setting('t.son'), 1) $$, '42501', null, 'and nobody can allow Fitness for it');
select pg_temp.login('son@example.com');
select throws_ok($$ select pg_temp.save() $$, '42501', null, 'a closed child saves nothing');
select pg_temp.server();
select private.delete_child(current_setting('t.son'));
select is(pg_temp.dates() + (select count(*)::int from public.fitness_trainings) + (select count(*)::int from public.fitness_test_results), 0, 'deleting the child deletes everything of Fitness');
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.my_children_fitness() $$, '42501', null, 'a visitor cannot ask');
select throws_ok($$ select public.stop_child_fitness('x') $$, '42501', null, 'or stop');

select * from finish();
rollback;
