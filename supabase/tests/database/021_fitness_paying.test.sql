-- Sportech Fitness, piece F15: paid programmes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(52);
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

-- Prices
select pg_temp.login('fitness9@example.com');
select throws_ok($$ update public.fitness_programmes set price_ugx = 500 where name = 'Free' $$, '23514', null, 'a price is at least 1,000');
select throws_ok($$ update public.fitness_programmes set price_ugx = -1 where name = 'Free' $$, '23514', null, 'and not below zero');
update public.fitness_programmes set price_ugx = 25000 where name = 'Paid';
select is((select status || ' ' || is_shown from public.fitness_programmes where name = 'Paid'), 'approved true', 'another price needs no new check');
update public.fitness_programmes set price_ugx = 20000 where name = 'Paid';

-- Not paid yet
select pg_temp.login('stranger@example.com');
select is((select string_agg(name || ' ' || price_ugx || ' ' || mine, ',' order by name) from public.fitness_programme_list()), 'Free 0 false,Paid 20000 false', 'the list gives the price');
select is(pg_temp.page('2') ->> 'full', 'true', 'a free programme is open with an account');
select is((pg_temp.page('1') ->> 'full') || ' ' || (pg_temp.page('1') ->> 'price_ugx'), 'false 20000', 'a paid one is not');
select ok(pg_temp.page('1')::text not like '%aaaaaaaaaaa%' and pg_temp.page('1')::text not like '%Jump%', 'and its locked videos are not sent');
select lives_ok($$ select pg_temp.train('1', 'day-00001') $$, 'the first day is free to try');
select throws_ok($$ select pg_temp.train('1', 'day-00002') $$, '42501', null, 'the second day is not');
select throws_ok($$ select * from public.fitness_access $$, '42501', null, 'nobody reads the table');
select throws_ok($$ insert into public.fitness_access (user_id, programme_id, source) values (auth.uid(), 'bbbbbbbb-0000-4000-8000-000000000001', 'admin') $$, '42501', null, 'or gives a programme to himself');
select throws_ok($$ select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'stranger@example.com') $$, '42501', null, 'also not with the function of the administrator');
select throws_ok($$ select pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001') $$, '42501', null, 'only the server starts a payment');

-- Paying online
select pg_temp.server();
select throws_ok($$ select pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000002') $$, '42501', null, 'a free programme cannot be paid');
select throws_ok($$ select pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000009') $$, '42501', null, 'nor one that does not exist');
select throws_ok($$ select pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001_' || current_setting('t.son')) $$, '42501', null, 'nobody pays for the child of someone else');
select throws_ok($$ select pg_temp.buy('son@example.com', 'bbbbbbbb-0000-4000-8000-000000000001') $$, '42501', null, 'a child does not pay');
select set_config('t.p1', pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001'), true);
select results_eq($$ select amount, service, description from public.payments where id = current_setting('t.p1') $$, $$ values (20000::numeric, 'fitness', 'Sportech Fitness programme: Paid') $$, 'the price comes from the programme');
select is(pg_temp.result(current_setting('t.p1'), 'paid', 5), 'mismatch', 'a wrong amount');
select is(pg_temp.have(), '', 'opens nothing');
select is(pg_temp.result(current_setting('t.p1'), 'paid'), 'paid', 'the right amount');
select is(pg_temp.have(), 'stranger payment', 'opens the programme');
select throws_ok($$ select pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001') $$, '42501', null, 'nobody pays twice');
select pg_temp.login('stranger@example.com');
select is((pg_temp.page('1') ->> 'full') || ' ' || (pg_temp.page('1') ->> 'mine'), 'true true', 'now the page is open');
select lives_ok($$ select pg_temp.train('1', 'day-00002') $$, 'and the second day too');
select is((public.fitness_programme_page('bbbbbbbb-0000-4000-8000-000000000001', true)) ->> 'full', 'false', 'as a visitor it still looks closed');
select is((select mine from public.fitness_programme_list() where name = 'Paid'), true, 'the list says it is theirs');

-- A parent pays for the child
select pg_temp.server();
select set_config('t.p2', pg_temp.buy('mother@example.com', 'bbbbbbbb-0000-4000-8000-000000000001_' || current_setting('t.son')), true);
select is((select description from public.payments where id = current_setting('t.p2')), 'Sportech Fitness programme: Paid', 'the name of the child is not sent to the payment company');
select pg_temp.result(current_setting('t.p2'), 'paid');
select is(pg_temp.have(), 'son payment,stranger payment', 'the programme opens for the child, not for the parent');
select pg_temp.login('son@example.com');
select is(pg_temp.page('1') ->> 'full', 'true', 'who can train now');

-- Administrators
select pg_temp.login('fitness9@example.com');
select is((select count(*)::int from public.admin_payments_list()), 2, 'the Fitness administrator sees the payments of Fitness');
select lives_ok($$ select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', ' Mother@Example.com ') $$, 'and marks a programme as paid');
select throws_ok($$ select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'mother@example.com') $$, '22023', null, 'once');
select throws_ok($$ select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'nobody@example.com') $$, '22023', null, 'for a real account');
select throws_ok($$ select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000002', 'mother@example.com') $$, '22023', null, 'and a paid programme');
select is((select string_agg(person_email || ' ' || source, ',' order by person_email) from public.fitness_access_list()), 'mother@example.com admin,son@example.com payment,stranger@example.com payment', 'the list shows who has it');
select throws_ok($$ select public.fitness_take_access((select id from public.fitness_access_list() where person_email = 'stranger@example.com')) $$, '22023', null, 'an online payment is not simply taken back');
select lives_ok($$ select public.fitness_take_access((select id from public.fitness_access_list() where person_email = 'mother@example.com')) $$, 'a mistake of the administrator is');
select throws_ok($$ delete from public.fitness_programmes where name = 'Paid' $$, '23503', null, 'a bought programme is not deleted');

-- Refund
select lives_ok($$ select public.request_payment_refund(current_setting('t.p1'), 'Asked within 7 days') $$, 'the administrator asks for a refund');
select pg_temp.server();
select is(pg_temp.have(), 'son payment,stranger payment', 'the programme stays open until the money is back');
select is(pg_temp.result(current_setting('t.p1'), 'reversed'), 'refunded', 'the money is back');
select is(pg_temp.have(), 'son payment', 'then it closes');
select pg_temp.login('stranger@example.com');
select throws_ok($$ select pg_temp.train('1', 'day-00002') $$, '42501', null, 'and the second day is locked again');

-- Money that arrives when the programme is already open
select pg_temp.server();
select set_config('t.p3', pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001'), true);
select pg_temp.login('fitness9@example.com');
select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'stranger@example.com');
select pg_temp.server();
select is(pg_temp.result(current_setting('t.p3'), 'paid'), 'paid', 'a payment is always recorded');
select is((select paid_after_cancel from public.payments where id = current_setting('t.p3')), true, 'and marked for a refund when it opens nothing new');

-- A free programme gets a price
select pg_temp.login('stranger@example.com');
select pg_temp.train('2', 'day-00001');
select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set price_ugx = 5000 where name = 'Free';
select pg_temp.login('stranger@example.com');
select is(pg_temp.page('2') ->> 'full', 'true', 'who trained with it keeps it');
select pg_temp.login('mother@example.com');
select is(pg_temp.page('2') ->> 'full', 'false', 'others pay');

-- Deleting the child, and visitors
select public.close_child_account(current_setting('t.son'));
select pg_temp.server();
select private.delete_child(current_setting('t.son'));
select ok(pg_temp.have() not like '%son%', 'deleting the child takes the programme with it');
select is((select status from public.payments where id = current_setting('t.p2')), 'paid', 'the payment of the parent stays in the books');
select set_config('role', 'anon', true);
select is(pg_temp.page('1') ->> 'full', 'false', 'a visitor sees the closed page');
select throws_ok($$ select * from public.fitness_access_list() $$, '42501', null, 'and no list of people');

select * from finish();
rollback;
