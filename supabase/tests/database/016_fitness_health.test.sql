-- Sportech Fitness, piece F9: the health questions.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(19);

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


insert into public.admins (id, email, display_name, admin_tier, status, assigned_platforms)
  select id::text, email, 'Trainer Tom', 'admin', 'active', array['sportech-fitness'] from auth.users where email = 'trainer9@example.com';
create or replace function pg_temp.uid(p_email text) returns uuid language sql stable security definer as $$ select id from auth.users where email = p_email $$;

select pg_temp.login('fitness9@example.com');
select is(public.my_fitness_health_date(), null, 'nobody has finished the questions at first');
select throws_ok($$ select public.finish_fitness_health(0) $$, '55000', null, 'an old set of questions is refused');
select throws_ok($$ select public.finish_fitness_health(null) $$, '55000', null, 'nor without a version');
select ok(public.finish_fitness_health(1) is not null, 'the questions are finished');
select ok(public.my_fitness_health_date() is not null, 'and that is remembered');
select throws_ok($$ select * from public.fitness_health_checks $$, '42501', null, 'the table cannot be read directly');
select throws_ok($$ insert into public.fitness_health_checks (user_id, version) values (auth.uid(), 1) $$, '42501', null, 'nor written');
select pg_temp.login('sportechinnovationsug@gmail.com');
select throws_ok($$ select * from public.fitness_health_checks $$, '42501', null, 'not even by the owner');
select is(public.my_fitness_health_date(), null, 'who sees only the own date');

select pg_temp.logout();
select is((select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'fitness_health_checks'),
  'user_id,version,finished_at', 'no answer is kept');
update public.fitness_health_checks set finished_at = now() - interval '13 months';
select pg_temp.login('fitness9@example.com');
select is(public.my_fitness_health_date(), null, 'after a year the questions come again');
select ok(public.finish_fitness_health(1) > now() - interval '1 minute', 'and can be finished again');
select pg_temp.logout();
select is((select count(*)::int from public.fitness_health_checks), 1, 'one line for a person');
update public.fitness_health_checks set version = 0;
select pg_temp.login('fitness9@example.com');
select is(public.my_fitness_health_date(), null, 'new questions must be answered too');

select pg_temp.login('learner9@example.com');
select is(public.my_fitness_health_date(), null, 'until Fitness opens, a learner gets nothing');
select throws_ok($$ select public.finish_fitness_health(1) $$, '42501', null, 'and cannot finish the questions');
select pg_temp.logout();
delete from auth.users where email = 'fitness9@example.com';
select is((select count(*)::int from public.fitness_health_checks), 0, 'the date is deleted together with the account');
select set_config('role', 'anon', true);
select throws_ok($$ select public.my_fitness_health_date() $$, '42501', null, 'a visitor cannot ask');
select throws_ok($$ select public.finish_fitness_health(1) $$, '42501', null, 'nor finish');

select * from finish();
rollback;
