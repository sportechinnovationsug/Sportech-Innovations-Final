-- Sportech Fitness, piece F17a-2: who has a paid programme keeps it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);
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


-- 'stranger' buys, the mother buys for her son, 'other' has nothing.
select pg_temp.adult('other@example.com');
insert into public.fitness_health_checks (user_id, version) select id, 1 from auth.users where email = 'other@example.com';
update public.parent_requests set child_user_id = pg_temp.uid('son@example.com')::uuid where id = current_setting('t.son');
select pg_temp.server();
select pg_temp.result(pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001'), 'paid');
select pg_temp.result(pg_temp.buy('mother@example.com', 'bbbbbbbb-0000-4000-8000-000000000001_' || current_setting('t.son')), 'paid');
create or replace function pg_temp.names() returns text language sql as $$ select coalesce(string_agg(name || case when mine then '*' else '' end, ',' order by name), '') from public.fitness_programme_list() $$;
create or replace function pg_temp.bell(p text) returns text language sql security definer as $$ select coalesce(string_agg(n.title, '|' order by n.title), '') from public.notifications n where n.user_id = pg_temp.uid(p) $$;
create or replace function pg_temp.wipe() returns void language sql security definer as $$ delete from public.notifications; $$;
select pg_temp.wipe();

-- While a trainer changes it
select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set name = 'New name', plan = jsonb_set(plan, '{0,days}', jsonb_build_array(plan -> 0 -> 'days' -> 0)) where name = 'Paid';
select is((select status || ' ' || is_shown from public.fitness_programmes where name = 'New name'), 'draft false', 'a changed programme leaves the list');
select pg_temp.login('stranger@example.com');
select is(pg_temp.names(), 'Free,Paid*', 'who has it still finds it, with the old name');
select is((select weeks || ' ' || training_days || ' ' || equipment || ' ' || youtube_id || ' ' || price_ugx from public.fitness_programme_list() where name = 'Paid'), '1 2 none dQw4w9WgXcQ 20000', 'as it was');
select is((pg_temp.page('1') ->> 'name') || ' ' || (pg_temp.page('1') ->> 'kept') || ' ' || (pg_temp.page('1') ->> 'full') || ' ' || (pg_temp.page('1') ->> 'open_day') || ' ' || jsonb_array_length(pg_temp.page('1') -> 'plan' -> 0 -> 'days'), 'Paid true true day-00001 2', 'and opens it whole');
select is(pg_temp.page('1') -> 'exercises' -> 'aaaaaaaa-0000-4000-8000-000000000003' ->> 'youtube_id', 'aaaaaaaaaaa', 'with the videos');
select is((public.fitness_programme_page('bbbbbbbb-0000-4000-8000-000000000001', true)), null, 'a visitor does not');
select lives_ok($$ select pg_temp.train('1', 'day-00002') $$, 'and trains a day that the trainer has taken out');
select is((select programme_name || ' ' || day_no from public.fitness_trainings), 'Paid 2', 'which counts');
select pg_temp.login('son@example.com');
select is(pg_temp.names(), 'Free,Paid*', 'the child too');
select pg_temp.login('other@example.com');
select is(pg_temp.names(), 'Free', 'others see nothing of it');
select is(pg_temp.page('1'), null, 'also not with the address');
select throws_ok($$ select pg_temp.train('1', 'day-00002') $$, '42501', null, 'and cannot train the paid days');
select throws_ok($$ select * from public.fitness_programme_versions $$, '42501', null, 'nobody reads the saved versions');
select throws_ok($$ select private.kept_programme('bbbbbbbb-0000-4000-8000-000000000001') $$, '42501', null, 'or asks for them directly');
select pg_temp.server();
select throws_ok($$ select pg_temp.buy('other@example.com', 'bbbbbbbb-0000-4000-8000-000000000001') $$, '42501', null, 'nobody buys it meanwhile');

-- A changed exercise
select pg_temp.login('fitness9@example.com');
select is((select training_days from public.fitness_access_use() where access_id in (select id from public.fitness_access_list() where person_email = 'stranger@example.com')), 1, 'the refund facts use the version that people have');
update public.fitness_exercises set steps = '{New step}' where name = 'Rope';
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('1') -> 'exercises' -> 'aaaaaaaa-0000-4000-8000-000000000003' -> 'steps' ->> 0, 'Jump', 'nobody trains with steps that were not checked');

-- The new version is approved
select pg_temp.login('fitness9@example.com');
select public.fitness_send_for_check(id) from public.fitness_programmes where name = 'New name';
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('1') ->> 'name', 'Paid', 'waiting changes nothing');
select pg_temp.login('sportechinnovationsug@gmail.com');
select public.fitness_check_programme(id, true, null, updated_at) from public.fitness_programmes where name = 'New name';
select pg_temp.login('stranger@example.com');
select is((pg_temp.page('1') ->> 'name') || ' ' || jsonb_array_length(pg_temp.page('1') -> 'plan' -> 0 -> 'days') || ' ' || pg_temp.names(), 'New name 1 New name*', 'after the approval they have the new version, also before it is shown');
select is(pg_temp.bell('stranger@example.com'), '', 'without a message, because nothing was closed');
select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set is_shown = true where name = 'New name';
select pg_temp.login('stranger@example.com');
select is((pg_temp.page('1') ->> 'kept') is null and pg_temp.names() = 'New name*', true, 'shown again: once in the list, and the normal page');
select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set is_shown = false where name = 'New name';
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('1') ->> 'full', 'true', 'taken off the list: they keep it');

-- Closing for safety
select throws_ok($$ select public.fitness_close_programme('bbbbbbbb-0000-4000-8000-000000000001', 'Unsafe jump') $$, '42501', null, 'people cannot close it');
select pg_temp.login('fitness9@example.com');
select throws_ok($$ select public.fitness_close_programme('bbbbbbbb-0000-4000-8000-000000000001', 'Unsafe jump') $$, '42501', null, 'nor an administrator who is no checker');
select throws_ok($$ update public.fitness_programmes set closed_at = null $$, '42501', null, 'and nobody writes it directly');
select pg_temp.login('sportechinnovationsug@gmail.com');
select throws_ok($$ select public.fitness_close_programme('bbbbbbbb-0000-4000-8000-000000000001', ' ') $$, '22023', null, 'a reason is needed');
select pg_temp.wipe();
select lives_ok($$ select public.fitness_close_programme('bbbbbbbb-0000-4000-8000-000000000001', 'Unsafe jump') $$, 'a checker closes it');
select throws_ok($$ select public.fitness_close_programme('bbbbbbbb-0000-4000-8000-000000000001', 'Again') $$, '55000', null, 'once');
select is((select status || ' ' || is_shown || ' ' || check_note from public.fitness_programmes where name = 'New name'), 'returned false Unsafe jump', 'it must be checked again');
select is(pg_temp.bell('stranger@example.com') || ' / ' || pg_temp.bell('son@example.com') || ' / ' || pg_temp.bell('mother@example.com') || ' / ' || pg_temp.bell('other@example.com'),
  'Closed for now: New name / Closed for now: New name / Closed for now: New name / ', 'the person, the child and the parent who paid are told');
select is((select count(*)::int from public.notifications where body like '%Unsafe jump%' and user_id <> pg_temp.uid('fitness9@example.com')), 0, 'the reason stays in the team');
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('1'), null, 'it is closed for those who have it');
select is(pg_temp.names(), '', 'also in the list');
select pg_temp.server(); select pg_temp.wipe();
select pg_temp.login('fitness9@example.com');
select public.fitness_send_for_check(id) from public.fitness_programmes where name = 'New name';
select pg_temp.login('sportechinnovationsug@gmail.com');
select public.fitness_check_programme(id, true, null, updated_at) from public.fitness_programmes where name = 'New name';
select is(pg_temp.bell('stranger@example.com') || ' / ' || pg_temp.bell('mother@example.com'), 'Open again: New name / Open again: New name', 'the next approval opens it and tells them');
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('1') ->> 'full', 'true', 'and they go on');

-- A refund ends it
select pg_temp.server();
delete from public.fitness_access where user_id = pg_temp.uid('stranger@example.com')::uuid;
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('1'), null, 'without the programme there is nothing to keep');

select * from finish();
rollback;
