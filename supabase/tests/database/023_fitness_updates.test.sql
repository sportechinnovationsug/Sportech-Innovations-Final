-- Sportech Fitness, piece F16b: the "updates" sign-up.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(12);
create or replace function pg_temp.login(p text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', (select json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text from auth.users where email = p), true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.visitor() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true); end $$;
with u as (insert into auth.users (email, email_confirmed_at, raw_user_meta_data)
  select x, now(), '{"sportech_signup":{"adult":"yes"}}' from unnest(array['fit@example.com', 'shop@example.com', 'person@example.com']) x returning id, email)
  insert into public.profiles (id, app_uid, email, role) select id, id::text, email, 'learner' from u;
insert into public.admins (id, email, admin_tier, status, assigned_platforms)
  select id::text, email, 'admin', 'active', array['sportech-' || case when email like 'fit%' then 'fitness' else 'shop' end] from auth.users where email in ('fit@example.com', 'shop@example.com');

select pg_temp.visitor();
select throws_ok($$ select public.subscribe_to_updates('a@example.com', 'fitness') $$, '42501', null, 'a visitor cannot sign up before Fitness is open');
select lives_ok($$ select public.subscribe_to_updates('a@example.com', 'shop') $$, 'the other lists work as before');
select throws_ok($$ select public.subscribe_to_updates('a@example.com', 'other') $$, '42501', null, 'an unknown list does not exist');
select pg_temp.login('fit@example.com');
select lives_ok($$ select public.subscribe_to_updates(' B@Example.com ', 'fitness') $$, 'who can see Fitness can sign up');
select lives_ok($$ select public.subscribe_to_updates('b@example.com', 'fitness') $$, 'twice is no error');
select throws_ok($$ select public.subscribe_to_updates('wrong', 'fitness') $$, '42501', null, 'a wrong address is refused');
select results_eq($$ select email, service from public.updates_signups $$, $$ values ('b@example.com', 'fitness') $$, 'a Fitness administrator reads only the Fitness list, once per address');
select pg_temp.login('shop@example.com');
select results_eq($$ select email, service from public.updates_signups $$, $$ values ('a@example.com', 'shop') $$, 'a Shop administrator reads only the Shop list');
delete from public.updates_signups where service = 'fitness';
select pg_temp.login('fit@example.com');
select is((select count(*)::int from public.updates_signups), 1, 'and removes nobody from the Fitness list');
delete from public.updates_signups where email = 'b@example.com';
select is((select count(*)::int from public.updates_signups), 0, 'the Fitness administrator can');

-- As if Fitness were open
select set_config('role', 'postgres', true);
create or replace function private.can_see_fitness() returns boolean language sql stable security definer set search_path = '' as $$ select true $$;
select pg_temp.visitor();
select lives_ok($$ select public.subscribe_to_updates('c@example.com', 'fitness') $$, 'after the opening, visitors sign up too');
select throws_ok($$ select * from public.updates_signups $$, '42501', null, 'but read nothing');
select * from finish();
rollback;
