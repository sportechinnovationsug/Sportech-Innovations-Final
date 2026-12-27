-- Task 10.1y: the email on a profile always matches the sign-in email.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create or replace function pg_temp.mk_user(p_id uuid, p_email text)
returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  values (p_id, p_email, now(), '{}', '{"sportech_signup":{"adult":"yes"}}', 'authenticated', 'authenticated');
$$;
create or replace function pg_temp.login(p_id uuid, p_email text)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'email', p_email, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.logout()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'learner@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a2', 'educator@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a3', 'sportechinnovationsug@gmail.com');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a4', null);

-- A learner signs up, claiming someone else's address
select pg_temp.login('00000000-0000-0000-0000-0000000000a1', 'learner@example.com');
select lives_ok($$
  insert into public.profiles (id, app_uid, email, role) values
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'sportechinnovationsug@gmail.com', 'learner')
$$, 'sign-up is not refused');
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'learner@example.com',
  'the claimed address is replaced with the sign-in email');

select lives_ok($$ update public.profiles set email = 'other@example.com', display_name = 'Akello'
  where id = '00000000-0000-0000-0000-0000000000a1' $$, 'saving the profile still works');
select results_eq($$ select email, display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1' $$,
  $$ values ('learner@example.com', 'Akello') $$, 'the name is saved and the email stays the sign-in email');

-- Same person: delete the profile and create it again
select lives_ok($$ delete from public.profiles where id = '00000000-0000-0000-0000-0000000000a1' $$, 'own profile can be deleted');
select lives_ok($$
  insert into public.profiles (id, app_uid, email, role) values
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'other@example.com', 'learner')
$$, 'and created again');
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'learner@example.com',
  'still the sign-in email');

-- The upsert the app uses
select lives_ok($$
  insert into public.profiles (id, app_uid, email, role, district) values
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'other@example.com', 'learner', 'Kampala')
  on conflict (id) do update set email = excluded.email, district = excluded.district
$$, 'the app''s save works');
select results_eq($$ select email, district from public.profiles where id = '00000000-0000-0000-0000-0000000000a1' $$,
  $$ values ('learner@example.com', 'Kampala') $$, 'upsert keeps the sign-in email');

-- Someone without a sign-in email cannot claim one
select pg_temp.login('00000000-0000-0000-0000-0000000000a4', '');
select throws_ok($$
  insert into public.profiles (id, app_uid, email, role) values
    ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a4', 'other@example.com', 'learner')
$$, '42501', null, 'an account without an email cannot claim one');

-- The super admin creates an educator's profile
select pg_temp.login('00000000-0000-0000-0000-0000000000a3', 'sportechinnovationsug@gmail.com');
select lives_ok($$
  insert into public.profiles (id, app_uid, email, role) values
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'educator@example.com', 'educator')
$$, 'the super admin can create a staff profile');
update public.profiles set email = 'contact@example.com', title = 'Coach' where id = '00000000-0000-0000-0000-0000000000a2';
select results_eq($$ select email, title from public.profiles where id = '00000000-0000-0000-0000-0000000000a2' $$,
  $$ values ('educator@example.com', 'Coach') $$, 'admin edits are saved but the email stays the sign-in email');

-- A changed sign-in email is copied to the profile
select pg_temp.logout();
update auth.users set email = 'new-address@example.com' where id = '00000000-0000-0000-0000-0000000000a1';
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'new-address@example.com',
  'a changed sign-in email is copied to the profile');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1', 'new-address@example.com');
select lives_ok($$ update public.profiles set bio = 'Hi' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  'and the person can still edit their profile');
select pg_temp.logout();
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000a4';
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000a4'), 0,
  'signing in without a profile is unaffected');

select * from finish();
rollback;
