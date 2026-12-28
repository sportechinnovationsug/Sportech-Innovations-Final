-- Sportech Fitness, piece F10: finished trainings.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(22);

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
create or replace function pg_temp.item(p_ex text, p_more jsonb default '{}') returns jsonb language sql volatile as $$
  select jsonb_build_object('id', gen_random_uuid(), 'exercise', p_ex, 'sets', 3, 'kind', 'reps', 'amount', 10, 'pause', 60) || p_more $$;
create or replace function pg_temp.day(p_items jsonb, p_rest boolean default false) returns jsonb language sql volatile as $$
  select jsonb_build_object('id', gen_random_uuid(), 'title', '', 'rest', p_rest, 'items', p_items) $$;
create or replace function pg_temp.week(variadic p_days jsonb[]) returns jsonb language sql volatile as $$
  select jsonb_build_object('id', gen_random_uuid(), 'days', to_jsonb(p_days)) $$;
create or replace function pg_temp.one(p_ex text, p_more jsonb default '{}') returns jsonb language sql volatile as $$
  select jsonb_build_array(pg_temp.week(pg_temp.day(jsonb_build_array(pg_temp.item(p_ex, p_more))))) $$;
create or replace function pg_temp.set_plan(p_plan jsonb) returns void language sql volatile as $$
  update public.fitness_programmes set plan = p_plan $$;
create or replace function pg_temp.add(p_name text, p_plan jsonb, p_shown boolean default false) returns void language sql as $$
  insert into public.fitness_programmes (name, summary, level, goal, audience, plan, is_shown) values (p_name, 'Text', 'beginner', 'general', 'everyone', p_plan, p_shown) $$;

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


insert into public.admins (id, email, display_name, admin_tier, status, assigned_platforms)
  select id::text, email, 'Trainer Tom', 'admin', 'active', array['sportech-fitness'] from auth.users where email = 'trainer9@example.com';
insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Squat', 'beginner', 'legs', 'none', 'dQw4w9WgXcQ', '{Down}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Draft', 'beginner', 'legs', 'none', null, '{}', '{}', false);

create or replace function pg_temp.uid(p_email text) returns text language sql stable security definer as $$ select id::text from auth.users where email = p_email $$;
create or replace function pg_temp.st() returns text language sql stable as $$ select status || case when is_shown then ' shown' else '' end from public.fitness_programmes $$;
create or replace function pg_temp.send() returns void language sql volatile as $$ select public.fitness_send_for_check(id) from public.fitness_programmes $$;
create or replace function pg_temp.decide(p_ok boolean, p_note text default null) returns void language sql volatile as $$
  select public.fitness_check_programme(id, p_ok, p_note, updated_at) from public.fitness_programmes $$;
-- now() stands still inside one transaction, so the test moves "updated_at" itself where it matters.

create or replace function pg_temp.names() returns text language sql stable as $$ select string_agg(name, ',' order by name) from public.fitness_programme_list() $$;
create or replace function pg_temp.publish() returns void language plpgsql as $$
declare p record;
begin
  for p in select id from public.fitness_programmes where status = 'draft' loop
    perform public.fitness_send_for_check(p.id);
    perform public.fitness_check_programme(p.id, true, null, (select updated_at from public.fitness_programmes where id = p.id));
    update public.fitness_programmes set is_shown = true where id = p.id;
  end loop;
end $$;
insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Rope', 'beginner', 'legs', 'simple', 'aaaaaaaaaaa', '{Jump}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'Sprint', 'beginner', 'legs', 'field', 'bbbbbbbbbbb', '{Run}', '{Stop}', true);

create temp table known (id uuid, d1 text, d2 text, rest text); grant all on known to public;
create or replace function pg_temp.fin(p_n text, p_day text, p_sets integer default 3, p_sec integer default 600) returns void language sql volatile as $$
  select public.fitness_finish_training(('cccccccc-0000-4000-8000-0000000000' || p_n)::uuid, (select id from known), p_day, p_sets, p_sec) $$;
create or replace function pg_temp.mine() returns text language sql stable as $$
  select string_agg(week_no || '/' || day_no || ' ' || sets_done || ' of ' || sets_total || ' ' || programme_name, ', ' order by id) from public.fitness_trainings $$;

select pg_temp.login('fitness9@example.com');
select pg_temp.add('Easy', jsonb_build_array(
  pg_temp.week(pg_temp.day('[]', true), pg_temp.day(jsonb_build_array(pg_temp.item('aaaaaaaa-0000-4000-8000-000000000001'), pg_temp.item('aaaaaaaa-0000-4000-8000-000000000003', '{"sets":2}')))),
  pg_temp.week(pg_temp.day(jsonb_build_array(pg_temp.item('aaaaaaaa-0000-4000-8000-000000000003'))))));
insert into known select id, plan #>> '{0,days,1,id}', plan #>> '{1,days,0,id}', plan #>> '{0,days,0,id}' from public.fitness_programmes;
select throws_ok($$ select pg_temp.fin('01', (select d1 from known)) $$, '42501', null, 'no training without the health questions');
select public.finish_fitness_health(1);
select lives_ok($$ select pg_temp.fin('01', (select d1 from known), 5) $$, 'a finished training is saved');
select is(pg_temp.mine(), '1/2 5 of 5 Easy', 'week, day and all sets are worked out by the server');
select lives_ok($$ select pg_temp.fin('01', (select d1 from known), 5) $$, 'sent twice after a bad connection');
select is((select count(*)::int from public.fitness_trainings), 1, 'it counts once');
select throws_ok($$ select pg_temp.fin('02', (select rest from known)) $$, 'P0002', null, 'a rest day is not a training');
select throws_ok($$ select pg_temp.fin('02', 'other-day') $$, 'P0002', null, 'nor an unknown day');
select throws_ok($$ select pg_temp.fin('02', (select d1 from known), 6) $$, '22023', null, 'not more sets than planned');
select throws_ok($$ select pg_temp.fin('02', (select d1 from known), 0) $$, '22023', null, 'at least one set');
select throws_ok($$ select pg_temp.fin('02', (select d1 from known), 3, 90000) $$, '22023', null, 'no impossible time');
select lives_ok($$ select pg_temp.fin('02', (select d2 from known), 1) $$, 'a part of a day counts too');
select is(pg_temp.mine(), '1/2 5 of 5 Easy, 2/1 1 of 3 Easy', 'with the sets that were done');
select throws_ok($$ insert into public.fitness_trainings (id, user_id, programme_name, day_id, week_no, day_no, sets_done, sets_total, seconds) values (gen_random_uuid(), auth.uid(), 'x', 'x', 1, 1, 1, 1, 1) $$, '42501', null, 'the table is not written directly');
select throws_ok($$ update public.fitness_trainings set sets_done = 3 $$, '42501', null, 'nor changed');
select throws_ok($$ delete from public.fitness_trainings $$, '42501', null, 'nor deleted');
select throws_ok($$ select pg_temp.fin(lpad(n::text, 2, '0'), (select d1 from known)) from generate_series(10, 40) n $$, '42501', null, 'not more than 20 trainings in a day');

select pg_temp.login('sportechinnovationsug@gmail.com');
select is((select count(*)::int from public.fitness_trainings), 0, 'the owner does not see the trainings of others');
delete from public.fitness_programmes;
select pg_temp.login('fitness9@example.com');
select is(pg_temp.mine(), '1/2 5 of 5 Easy, 2/1 1 of 3 Easy', 'the own history stays when a programme is deleted');
select pg_temp.login('learner9@example.com');
select throws_ok($$ select pg_temp.fin('50', 'x') $$, '42501', null, 'until Fitness opens, a learner cannot train');
select pg_temp.logout();
delete from auth.users where email = 'fitness9@example.com';
select is((select count(*)::int from public.fitness_trainings), 0, 'the history is deleted together with the account');
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.fitness_trainings $$, '42501', null, 'a visitor reads nothing');
select throws_ok($$ select public.fitness_finish_training(gen_random_uuid(), gen_random_uuid(), 'x', 1, 1) $$, '42501', null, 'and saves nothing');

select * from finish();
rollback;
