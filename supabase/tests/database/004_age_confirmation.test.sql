-- Task 10.5a: everyone confirms their age; the database enforces it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
create or replace function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create or replace function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Kampala')::date $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'existing@example.com', now(), '{}'),
  ('00000000-0000-0000-0000-0000000000d2', 'new@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
  ('00000000-0000-0000-0000-0000000000d3', 'odd@example.com', now(), '{"sportech_signup":{"adult":"no"}}');
insert into public.profiles (id, app_uid, email, role)
  select id, id::text, email, 'learner' from auth.users where id::text like '%00d_';
insert into public.courses (id, title, service_id, publication_status, is_free, price_ugx) values
  ('f1', 'Free', 'code-academy', 'published', true, 0), ('p1', 'Paid', 'code-academy', 'published', false, 5000);
insert into public.products (id, name, price, stock_quantity, is_active, slug, sku, category_id, image_url, sport, segment)
  values ('ball', 'Ball', 50000, 5, true, 'ball', 'B1', 'c', 'x', 'football', 'match_equipment');
create or replace function pg_temp.order_ball() returns void language sql as $$
  select public.place_order('{"customerName":"A","customerPhone":"+256700000000","deliveryAddress":"P","district":"K","items":[{"productId":"ball","quantity":1}]}'::jsonb) $$;
create or replace function pg_temp.enrol(p text, c text) returns void language sql as $$
  insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) values (p || '_' || c, p, c, 'x', 'code-academy', 'active') $$;

-- An account that has not answered yet
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select is(public.my_age_confirmed(), false, 'an existing account has not confirmed yet');
select throws_like($$ select pg_temp.order_ball() $$, '%confirm your age%', 'it cannot order');
select throws_like($$ select pg_temp.enrol('00000000-0000-0000-0000-0000000000d1', 'f1') $$, '%confirm your age%', 'or enrol');
select throws_ok($$ insert into public.age_confirmations (user_id) values ('00000000-0000-0000-0000-0000000000d1') $$, '42501', null, 'or write the confirmation itself');
select is((select count(*)::int from public.courses), 2, 'it can still look at courses');

-- Dates
select is(public.confirm_my_age((pg_temp.today() - interval '10 years')::date), 'minor', 'a child is recognised');
select is(public.confirm_my_age((pg_temp.today() - interval '18 years' + interval '1 day')::date), 'minor', 'one day before the 18th birthday is still a minor');
select throws_ok($$ select public.confirm_my_age(null) $$, '22023', null, 'an empty date is refused');
select throws_ok($$ select public.confirm_my_age((now() + interval '3 days')::date) $$, '22023', null, 'a future date is refused');
select throws_ok($$ select public.confirm_my_age('1800-01-01') $$, '22023', null, 'an impossible age is refused');
select is((select count(*)::int from public.age_confirmations), 0, 'nothing was stored about a minor');
select throws_like($$ select pg_temp.order_ball() $$, '%confirm your age%', 'and ordering stays closed');
select is(public.confirm_my_age((pg_temp.today() - interval '18 years')::date), 'adult', 'the 18th birthday counts');
select is(public.my_age_confirmed(), true, 'the confirmation is kept');
select lives_ok($$ select pg_temp.order_ball() $$, 'now ordering works');
select lives_ok($$ select pg_temp.enrol('00000000-0000-0000-0000-0000000000d1', 'f1') $$, 'and enrolling');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and column_name ~ 'birth'), 0, 'no date of birth is stored anywhere');

-- Someone who answered in the sign-up form is not asked again
select pg_temp.login('00000000-0000-0000-0000-0000000000d2');
select is(public.my_age_confirmed(), true, 'the sign-up answer counts');
select lives_ok($$ select pg_temp.order_ball() $$, 'and ordering works');
select is((select count(*)::int from public.age_confirmations), 0, 'one person cannot see another person''s confirmation');
select pg_temp.login('00000000-0000-0000-0000-0000000000d3');
select is(public.my_age_confirmed(), false, 'any other sign-up value does not count');

-- Payments, started by the server for a person
select pg_temp.logout();
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_like($$ select * from public.payment_start('00000000-0000-0000-0000-0000000000d3', 'course_enrolment', 'p1', 'sandbox') $$, '%confirm your age%', 'no payment starts without a confirmed age');
select lives_ok($$ select * from public.payment_start('00000000-0000-0000-0000-0000000000d2', 'course_enrolment', 'p1', 'sandbox') $$, 'and it works with one');

-- Visitors
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('role', 'anon', true);
select throws_ok($$ select public.confirm_my_age('1990-01-01') $$, '42501', null, 'visitors cannot call it');
select * from finish();
rollback;
