-- Sportech Fitness, piece F17a: the refund rule.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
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


-- As if Fitness were open (this test changes nothing for good)
create or replace function private.can_see_fitness() returns boolean language sql stable security definer set search_path = '' as $$ select true $$;
select pg_temp.adult('fitness9@example.com');
insert into public.admins (id, email, admin_tier, status, assigned_platforms) select id::text, email, 'admin', 'active', array['sportech-fitness'] from auth.users where email = 'fitness9@example.com';
insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Squat', 'beginner', 'legs', 'none', 'dQw4w9WgXcQ', '{Down}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Rope', 'beginner', 'legs', 'none', 'aaaaaaaaaaa', '{Jump}', '{Stop}', true);
insert into public.fitness_programmes (id, name, summary, level, goal, audience, plan, price_ugx)
  select v.id::uuid, v.name, 'Text', 'beginner', 'general', 'everyone', '[{"id":"week-0001","days":[{"id":"day-00001","title":"","rest":false,"items":[{"id":"item-0001","exercise":"aaaaaaaa-0000-4000-8000-000000000001","sets":2,"kind":"reps","amount":10,"pause":60}]},{"id":"day-00002","title":"","rest":false,"items":[{"id":"item-0002","exercise":"aaaaaaaa-0000-4000-8000-000000000003","sets":2,"kind":"reps","amount":10,"pause":60}]}]}]', v.price
    from (values ('bbbbbbbb-0000-4000-8000-000000000001', 'Paid', 20000), ('bbbbbbbb-0000-4000-8000-000000000002', 'Free', 0)) v(id, name, price);
update public.fitness_programmes set status = 'approved';
update public.fitness_programmes set is_shown = true;
insert into public.fitness_health_checks (user_id, version) select id, 1 from auth.users where email in ('mother@example.com', 'stranger@example.com', 'son@example.com');

create or replace function pg_temp.page(n text) returns jsonb language sql as $$ select public.fitness_programme_page(('bbbbbbbb-0000-4000-8000-00000000000' || n)::uuid) $$;
create or replace function pg_temp.train(n text, p_day text) returns void language sql volatile as $$ select public.fitness_finish_training(gen_random_uuid(), ('bbbbbbbb-0000-4000-8000-00000000000' || n)::uuid, p_day, 2, 60) $$;
create or replace function pg_temp.buy(p text, p_target text) returns text language sql volatile as $$ select payment_id from public.payment_start(pg_temp.uid(p), 'fitness_programme', p_target, 'sandbox') $$;
create or replace function pg_temp.result(p_id text, p_result text, p_amount numeric default 20000) returns text language sql volatile as $$ select public.payment_record_result(p_id, 't' || p_id, p_result, p_amount, 'UGX', 'X', 'MTN', 'c' || p_id) $$;
create or replace function pg_temp.have() returns text language sql security definer as $$ select coalesce(string_agg(split_part(u.email, '@', 1) || ' ' || a.source, ',' order by u.email), '') from public.fitness_access a join auth.users u on u.id = a.user_id $$;


create or replace function pg_temp.use() returns text language sql as $$ select coalesce(string_agg(training_days::text, ',' order by opened_at, training_days), '') from public.fitness_access_use() $$;
create or replace function pg_temp.later() returns void language sql security definer as $$ update public.fitness_access set created_at = now() - interval '1 hour' $$;
-- A third training day.
update public.fitness_programmes set plan = jsonb_set(plan, '{0,days,2}', replace((plan -> 0 -> 'days' -> 1)::text, 'item-0002', 'item-0009')::jsonb || '{"id":"day-00003"}') where name = 'Paid';
update public.fitness_programmes set status = 'approved' where name = 'Paid';
update public.fitness_programmes set is_shown = true where name = 'Paid';

select pg_temp.login('stranger@example.com');
select pg_temp.train('1', 'day-00001');
select pg_temp.server();
select set_config('t.p1', pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001'), true);
select pg_temp.result(current_setting('t.p1'), 'paid');
select pg_temp.later();
select pg_temp.login('fitness9@example.com');
select is(pg_temp.use(), '0', 'the free day does not count');
select pg_temp.login('stranger@example.com');
select pg_temp.train('1', 'day-00001'); select pg_temp.train('1', 'day-00002'); select pg_temp.train('1', 'day-00002');
select pg_temp.login('fitness9@example.com');
select is(pg_temp.use(), '1', 'the same day twice counts once');
select pg_temp.login('stranger@example.com');
select pg_temp.train('1', 'day-00003'); select pg_temp.train('2', 'day-00002');
select is((select count(*)::int from public.fitness_access_use()), 0, 'others read nothing');
select pg_temp.login('fitness9@example.com');
select results_eq($$ select payment_id, training_days from public.fitness_access_use() $$, $$ values (current_setting('t.p1'), 2) $$, 'other programmes do not count, and the payment is named');
select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'mother@example.com');
select is((select count(*)::int from public.fitness_access_use() where payment_id is null and training_days = 0), 1, 'marked as paid is in the list too');
select is((select count(*)::int from public.fitness_access_use() u join public.fitness_access_list() l on l.id = u.access_id), 2, 'and fits the list of people');
select pg_temp.server();
insert into public.fitness_access (user_id, programme_id, source) values (pg_temp.uid('son@example.com')::uuid, 'bbbbbbbb-0000-4000-8000-000000000001', 'before');
select pg_temp.login('fitness9@example.com');
select is((select count(*)::int from public.fitness_access_use()), 2, 'who never paid is not');
select set_config('role', 'postgres', true); select set_config('role', 'anon', true);
select throws_ok($$ select * from public.fitness_access_use() $$, '42501', null, 'a visitor cannot ask');
select set_config('role', 'postgres', true);
select is((select count(*)::int from public.fitness_trainings), 6, 'all trainings are still there');
select * from finish();
rollback;
