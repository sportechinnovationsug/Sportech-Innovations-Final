-- Sportech Fitness, piece F13: the language of a session.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(18);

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

create or replace function pg_temp.publish() returns void language plpgsql as $$
declare p record;
begin
  for p in select id from public.fitness_programmes where status = 'draft' loop
    perform public.fitness_send_for_check(p.id);
    perform public.fitness_check_programme(p.id, true, null, (select updated_at from public.fitness_programmes where id = p.id));
    update public.fitness_programmes set is_shown = true where id = p.id;
  end loop;
end $$;
select pg_temp.login('fitness9@example.com');
select is((select string_agg(distinct language, ',') from public.fitness_tests), 'en', 'what was there before is in English');
select throws_ok($$ update public.fitness_exercises set language = 'fr' where name = 'Squat' $$, '23514', null, 'only the three languages');
select throws_ok($$ insert into public.fitness_exercises (name, level, body_part, equipment, language, youtube_id, steps, safety_tips, is_shown) values ('Squat', 'beginner', 'legs', 'none', 'lg', 'aaaaaaaaaaa', '{a}', '{b}', true) $$, '23514', null, 'a Luganda video is not shown without English captions');
select lives_ok($$ insert into public.fitness_exercises (id, name, level, body_part, equipment, language, english_captions, youtube_id, steps, safety_tips, is_shown) values ('aaaaaaaa-0000-4000-8000-000000000005', 'Squat', 'beginner', 'legs', 'none', 'lg', true, 'aaaaaaaaaaa', '{a}', '{b}', true) $$, 'with captions it is, and the same name may be used in another language');
select throws_ok($$ insert into public.fitness_exercises (name, level, body_part, equipment, language) values (' squat', 'beginner', 'legs', 'none', 'lg') $$, '23505', null, 'but not twice in one language');
select throws_ok($$ update public.fitness_tests set language = 'sw', is_shown = true, youtube_id = 'aaaaaaaaaaa' where name = 'Plank' $$, '23514', null, 'tests need the captions too');
select lives_ok($$ update public.fitness_tests set language = 'sw', english_captions = true, is_shown = true, youtube_id = 'aaaaaaaaaaa' where name = 'Plank' $$, 'a Swahili test with captions is shown');
select is((select language from public.fitness_test_list()), 'sw', 'the list of tests gives the language');
select pg_temp.add('Easy', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001'));
select lives_ok($$ insert into public.fitness_programmes (name, summary, level, goal, audience, plan, language) values ('Easy', 'Text', 'beginner', 'general', 'everyone', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000005'), 'lg') $$, 'a programme with the same name in Luganda');
select throws_ok($$ insert into public.fitness_programmes (name, level, goal, audience, language) values ('easy ', 'beginner', 'general', 'everyone', 'lg') $$, '23505', null, 'but not twice');
select pg_temp.login('sportechinnovationsug@gmail.com');
select pg_temp.publish();
select is((select string_agg(name || ' ' || language, ',' order by language) from public.fitness_programme_list()), 'Easy en,Easy lg', 'the list of programmes gives the language');
select is((select public.fitness_programme_page(id) ->> 'language' from public.fitness_programme_list() where language = 'lg'), 'lg', 'so does the page');
select is((select public.fitness_programme_page(id) #>> '{exercises,aaaaaaaa-0000-4000-8000-000000000005,language}' from public.fitness_programme_list() where language = 'lg'), 'lg', 'with the language of each exercise');
update public.fitness_programmes set language = 'sw' where language = 'lg';
select is((select status from public.fitness_programmes where language = 'sw'), 'draft', 'a changed language must be checked again');
select is((select count(*)::int from public.fitness_programme_list()), 1, 'and the programme is hidden until then');
update public.fitness_exercises set language = 'sw', english_captions = true where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is((select status from public.fitness_programmes where language = 'en'), 'waiting', 'so must a programme whose exercise changed its language');
select pg_temp.login('learner9@example.com');
select is((select count(*)::int from public.fitness_programme_list()) + (select count(*)::int from public.fitness_test_list()), 0, 'until Fitness opens, a learner sees nothing');
select pg_temp.logout();
select set_config('role', 'anon', true);
select is((select count(*)::int from public.fitness_programme_list()) + (select count(*)::int from public.fitness_test_list()), 0, 'nor does a visitor');

select * from finish();
rollback;
