-- Sportech Fitness, piece F4: the exercise library.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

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
create or replace function pg_temp.add(p_name text) returns void language sql as $$
  insert into public.fitness_exercises (name, level, body_part, equipment) values (p_name, 'beginner', 'legs', 'none') $$;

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


select pg_temp.login('fitness9@example.com');
select lives_ok($$ select pg_temp.add('Squat') $$, 'a Fitness administrator adds an exercise');
select is((select is_shown from public.fitness_exercises), false, 'a new one is hidden');
select is((select updated_by from public.fitness_exercises), private.app_uid(), 'who changed it is written down');
select throws_ok($$ select pg_temp.add(' squat ') $$, '23505', null, 'the same name is refused');
select throws_ok($$ update public.fitness_exercises set is_shown = true $$, '23514', null, 'an empty one cannot be shown');
select throws_ok($$ update public.fitness_exercises set is_shown = true, youtube_id = 'dQw4w9WgXcQ', steps = '{Down}' $$, '23514', null, 'nor one without a safety tip');
select lives_ok($$ update public.fitness_exercises set is_shown = true, youtube_id = 'dQw4w9WgXcQ', steps = '{Down,Up}', safety_tips = '{Back straight}' $$, 'a complete one can');
select throws_ok($$ update public.fitness_exercises set youtube_id = null $$, '23514', null, 'a shown one keeps its video');
select throws_ok($$ update public.fitness_exercises set youtube_id = 'https://evil.example' $$, '23514', null, 'only YouTube video codes');
select throws_ok($$ update public.fitness_exercises set picture = 'javascript:alert(1)' $$, '23514', null, 'only pictures');
select throws_ok($$ update public.fitness_exercises set steps = array_fill('x'::text, array[9]) $$, '23514', null, 'not more than 8 steps');
select throws_ok($$ update public.fitness_exercises set steps = array['ok', '  '] $$, '23514', null, 'no empty steps');
select throws_ok($$ update public.fitness_exercises set steps = array['ok', null] $$, '23514', null, 'no missing steps');
select throws_ok($$ update public.fitness_exercises set level = 'other' $$, '23514', null, 'only the known levels');

select pg_temp.logout();
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.fitness_exercises $$, '42501', null, 'a visitor cannot read it');
select throws_ok($$ select pg_temp.add('Hack') $$, '42501', null, 'nor write');
select pg_temp.login('learner9@example.com');
select is((select count(*)::int from public.fitness_exercises), 0, 'a learner reads nothing');
select throws_ok($$ select pg_temp.add('learner') $$, '42501', null, 'and adds nothing');
update public.fitness_exercises set name = 'Hacked';
delete from public.fitness_exercises;
select pg_temp.login('shop9@example.com');
select is((select count(*)::int from public.fitness_exercises), 0, 'a Shop administrator reads nothing');
select throws_ok($$ select pg_temp.add('shop') $$, '42501', null, 'and adds nothing');
update public.fitness_exercises set name = 'Hacked';
delete from public.fitness_exercises;
select pg_temp.login('education9@example.com');
select is((select count(*)::int from public.fitness_exercises), 0, 'an Education administrator reads nothing');
select throws_ok($$ select pg_temp.add('education') $$, '42501', null, 'and adds nothing');
update public.fitness_exercises set name = 'Hacked';
delete from public.fitness_exercises;

select pg_temp.logout();
select set_config('role', 'postgres', true);
select is((select name from public.fitness_exercises), 'Squat', 'nobody else changed or deleted it');
select pg_temp.login('sportechinnovationsug@gmail.com');
select is((select count(*)::int from public.fitness_exercises), 1, 'the owner reads it');
select lives_ok($$ update public.fitness_exercises set is_shown = false $$, 'the owner hides it');
select lives_ok($$ delete from public.fitness_exercises $$, 'the owner deletes it');
select is((select count(*)::int from public.fitness_exercises), 0, 'and it is gone');

select * from finish();
rollback;
