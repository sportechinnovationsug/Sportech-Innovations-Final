-- Sportech Fitness, piece F5: training programmes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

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
    from (values ('01', 'learner9@example.com'), ('02', 'shop9@example.com'), ('03', 'podcast9@example.com'), ('04', 'education9@example.com'), ('05', 'innovations9@example.com'), ('07', 'fitness9@example.com')) v(n, e);
insert into auth.users (id, email, email_confirmed_at) select '00000000-0000-0000-0000-000000000906', 'sportechinnovationsug@gmail.com', now()
  where not exists (select 1 from auth.users where email = 'sportechinnovationsug@gmail.com');
insert into public.profiles (id, app_uid, email, role, display_name)
  select id, id::text, email, 'learner', 'T' from auth.users where email like '%9@example.com' on conflict do nothing;
insert into public.admins (id, email, admin_tier, status, assigned_platforms)
  select id::text, email, 'admin', 'active', array['sportech-' || split_part(email, '9', 1)] from auth.users
   where email in ('shop9@example.com', 'podcast9@example.com', 'education9@example.com', 'innovations9@example.com', 'fitness9@example.com');


insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Squat', 'beginner', 'legs', 'none', 'dQw4w9WgXcQ', '{Down}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Draft', 'beginner', 'legs', 'none', null, '{}', '{}', false);

select pg_temp.login('fitness9@example.com');
select lives_ok($$ select pg_temp.add('Start', '[]') $$, 'an empty hidden programme can be saved');
select throws_ok($$ select pg_temp.add(' START ', '[]') $$, '23505', null, 'the same name is refused');
select throws_ok($$ update public.fitness_programmes set is_shown = true $$, '23514', null, 'an empty one cannot be shown');
select lives_ok($$ update public.fitness_programmes set plan = pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001') $$, 'a week with an exercise is saved');
select is((select count(*)::int from public.fitness_programme_exercises), 1, 'and its exercise is listed');
select throws_ok($$ update public.fitness_programmes set is_shown = true $$, '23514', null, 'a complete one still needs approval');
select pg_temp.set_plan('[]');
select throws_ok($$ select public.fitness_send_for_check(id) from public.fitness_programmes $$, '23514', null, 'an empty plan cannot be sent for checking');
select pg_temp.set_plan(jsonb_build_array(pg_temp.week(pg_temp.day('[]'))));
select throws_ok($$ select public.fitness_send_for_check(id) from public.fitness_programmes $$, '23514', null, 'nor an empty training day');
select pg_temp.set_plan(pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001') || '[{"id":"week-0002","days":[]}]');
select throws_ok($$ select public.fitness_send_for_check(id) from public.fitness_programmes $$, '23514', null, 'nor an empty week');
select pg_temp.set_plan(pg_temp.one('aaaaaaaa-0000-4000-8000-000000000002'));
select throws_ok($$ select public.fitness_send_for_check(id) from public.fitness_programmes $$, '23514', null, 'nor a hidden exercise');
select lives_ok($$ select pg_temp.set_plan(pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001') || jsonb_build_array(pg_temp.week(pg_temp.day('[]', true)))) $$, 'a rest day is fine');
select lives_ok($$ delete from public.fitness_exercises where name = 'Draft' $$, 'an unused exercise can be deleted');
select throws_ok($$ delete from public.fitness_exercises where name = 'Squat' $$, '23503', null, 'an exercise in use cannot be deleted');
select lives_ok($$ select public.fitness_send_for_check(id) from public.fitness_programmes $$, 'the complete one can be sent');

select throws_ok($$ select pg_temp.add('x1', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000009')) $$, '23503', null, 'an unknown exercise is refused');
select throws_ok($$ select pg_temp.add('x2', '{"a":1}') $$, '23514', null, 'the plan must be a list');
select throws_ok($$ select pg_temp.add('x3', '["week"]') $$, '23514', null, 'of real weeks');
select throws_ok($$ select pg_temp.add('x4', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001', '{"sets":0}')) $$, '23514', null, 'sets from 1');
select throws_ok($$ select pg_temp.add('x5', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001', '{"kind":"other"}')) $$, '23514', null, 'only repetitions or seconds');
select throws_ok($$ select pg_temp.add('x6', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001', '{"amount":null}')) $$, '23514', null, 'the number is needed');
select throws_ok($$ select pg_temp.add('x7', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001', '{"id":"week-0001"}') || '[{"id":"week-0001","days":[]}]') $$, '23514', null, 'every id once');
select throws_ok($$ select pg_temp.add('x8', (select jsonb_agg(pg_temp.week(pg_temp.day('[]'))) from generate_series(1, 13))) $$, '23514', null, 'not more than 12 weeks');
select throws_ok($$ insert into public.fitness_programme_exercises select id, 'aaaaaaaa-0000-4000-8000-000000000001' from public.fitness_programmes $$, '42501', null, 'the list of used exercises is not written by hand');

select pg_temp.logout();
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.fitness_programmes $$, '42501', null, 'a visitor cannot read programmes');
select throws_ok($$ select * from public.fitness_programme_exercises $$, '42501', null, 'nor what they use');
select pg_temp.login('learner9@example.com');
select is((select count(*)::int from public.fitness_programmes) + (select count(*)::int from public.fitness_programme_exercises), 0, 'a learner reads nothing');
select throws_ok($$ select pg_temp.add('learner', '[]') $$, '42501', null, 'and adds nothing');
update public.fitness_programmes set name = 'Hacked';
delete from public.fitness_programmes;
select pg_temp.login('shop9@example.com');
select is((select count(*)::int from public.fitness_programmes) + (select count(*)::int from public.fitness_programme_exercises), 0, 'a Shop administrator reads nothing');
select throws_ok($$ select pg_temp.add('shop', '[]') $$, '42501', null, 'and adds nothing');
update public.fitness_programmes set name = 'Hacked';
delete from public.fitness_programmes;
select pg_temp.login('education9@example.com');
select is((select count(*)::int from public.fitness_programmes) + (select count(*)::int from public.fitness_programme_exercises), 0, 'an Education administrator reads nothing');
select throws_ok($$ select pg_temp.add('education', '[]') $$, '42501', null, 'and adds nothing');
update public.fitness_programmes set name = 'Hacked';
delete from public.fitness_programmes;

select pg_temp.login('sportechinnovationsug@gmail.com');
select is((select name from public.fitness_programmes), 'Start', 'nobody else changed or deleted it');
select lives_ok($$ delete from public.fitness_programmes $$, 'the owner deletes it');
select is((select count(*)::int from public.fitness_programme_exercises), 0, 'its list of exercises is gone too');
select lives_ok($$ delete from public.fitness_exercises $$, 'and the exercise can now be deleted');

select * from finish();
rollback;
