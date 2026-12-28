-- Sportech Fitness, piece F16a: emails and messages under the bell.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);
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


create or replace function pg_temp.mails() returns text language sql security definer as $$
  select coalesce(string_agg(q.kind || '>' || split_part((select u.email from auth.users u where u.id::text = q.user_id), '@', 1), ',' order by q.kind, split_part((select u.email from auth.users u where u.id::text = q.user_id), '@', 1)), '') from public.email_queue q $$;
create or replace function pg_temp.bell(p text) returns text language sql security definer as $$
  select coalesce(string_agg(n.title, '|' order by n.title), '') from public.notifications n where n.user_id = pg_temp.uid(p) $$;
create or replace function pg_temp.sent(p_kind text) returns table (to_email text, details jsonb) language sql volatile security definer as $$
  select q.to_email, q.details from public.email_queue_take(20) q where q.kind = p_kind $$;
create or replace function pg_temp.wipe() returns void language sql security definer as $$ delete from public.email_queue; delete from public.notifications $$;
update public.profiles set display_name = split_part(email, '@', 1);
select pg_temp.adult('trainer9@example.com');
select pg_temp.adult('past9@example.com');
insert into public.admins (id, email, admin_tier, status, assigned_platforms) select id::text, email, 'admin', case when email like 'past%' then 'suspended' else 'active' end, array['sportech-fitness'] from auth.users where email in ('trainer9@example.com', 'past9@example.com');
insert into public.fitness_checkers (id, training) select id::text, 'Coach' from auth.users where email in ('trainer9@example.com', 'past9@example.com');
select pg_temp.wipe();

-- Checking
select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set summary = 'New text' where name = 'Free';
select public.fitness_send_for_check(id) from public.fitness_programmes where name = 'Free';
select is(pg_temp.mails(), 'fitness_waiting>sportechinnovationsug,fitness_waiting>trainer9', 'the owner and the active checkers get an email');
select is(pg_temp.bell('trainer9@example.com'), 'A programme waits for you: Free', 'and a message');
select is(pg_temp.bell('fitness9@example.com') || pg_temp.bell('past9@example.com'), '', 'not the sender, and no former checker');
select pg_temp.server();
select results_eq($$ select to_email, details ->> 'programme' from pg_temp.sent('fitness_waiting') order by 1 $$, $$ values ('sportechinnovationsug@gmail.com', 'Free'), ('trainer9@example.com', 'Free') $$, 'the server can send them');
select pg_temp.wipe();
select pg_temp.login('trainer9@example.com');
select public.fitness_check_programme(id, false, 'Please add a warm-up', updated_at) from public.fitness_programmes where name = 'Free';
select is(pg_temp.mails() || ' ' || pg_temp.bell('fitness9@example.com'), 'fitness_returned>fitness9 Sent back: Free', 'who changed it hears that it was sent back');
select pg_temp.server();
select results_eq($$ select to_email, details ->> 'note' from pg_temp.sent('fitness_returned') $$, $$ values ('fitness9@example.com', 'Please add a warm-up') $$, 'with the note');
select pg_temp.wipe();
select pg_temp.login('fitness9@example.com');
select public.fitness_send_for_check(id) from public.fitness_programmes where name = 'Free';
select pg_temp.login('trainer9@example.com');
select public.fitness_check_programme(id, true, null, updated_at) from public.fitness_programmes where name = 'Free';
select is(pg_temp.bell('fitness9@example.com'), 'Approved: Free', 'who changed it hears that it was approved');
select pg_temp.server();
select is((select count(*)::int from pg_temp.sent('fitness_waiting')), 0, 'a waiting email is not sent when it is already decided');
select is((select count(*)::int from public.email_queue where kind = 'fitness_waiting' and status = 'skipped'), 2, 'but left out');
select pg_temp.wipe();
select pg_temp.login('sportechinnovationsug@gmail.com');
update public.fitness_programmes set summary = 'Text 3' where name = 'Free';
select public.fitness_send_for_check(id) from public.fitness_programmes where name = 'Free';
select public.fitness_check_programme(id, true, null, updated_at) from public.fitness_programmes where name = 'Free';
select is(pg_temp.mails() || pg_temp.bell('sportechinnovationsug@gmail.com'), 'fitness_waiting>trainer9', 'the owner hears nothing about the own work');

-- Paying for oneself
select pg_temp.server();
select pg_temp.wipe();
select set_config('t.p1', pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001'), true);
select is(pg_temp.mails(), '', 'starting a payment tells nobody');
select pg_temp.result(current_setting('t.p1'), 'paid');
select pg_temp.result(current_setting('t.p1'), 'paid');
select is(pg_temp.mails(), 'fitness_paid>stranger,owner_fitness>stranger', 'one email to the buyer and one to Sportech');
select is(pg_temp.bell('stranger@example.com'), 'Open for you: Paid', 'and one message');
select results_eq($$ select kind, to_email, details ->> 'programme', details ->> 'amountUgx', details ->> 'test', details ? 'childName', details ->> 'name' from public.email_queue_take(20) order by kind $$,
  $$ values ('fitness_paid', 'stranger@example.com', 'Paid', '20000.00', 'true', true, 'stranger'), ('owner_fitness', null, 'Paid', '20000.00', 'true', false, 'stranger') $$, 'with the right details');
select pg_temp.wipe();
select pg_temp.login('fitness9@example.com');
select public.request_payment_refund(current_setting('t.p1'), 'Asked for it');
select pg_temp.server();
select is(pg_temp.mails(), '', 'a refund that is only asked for tells nobody');
select pg_temp.result(current_setting('t.p1'), 'reversed');
select is(pg_temp.mails() || ' ' || pg_temp.bell('stranger@example.com'), 'fitness_refunded>stranger Refund processed: Paid', 'the finished refund does');
select is((select to_email from pg_temp.sent('fitness_refunded')), 'stranger@example.com', 'and is sent');
select pg_temp.wipe();

-- A parent pays for the child
update public.parent_requests set child_user_id = pg_temp.uid('son@example.com')::uuid where id = current_setting('t.son');
select set_config('t.p2', pg_temp.buy('mother@example.com', 'bbbbbbbb-0000-4000-8000-000000000001_' || current_setting('t.son')), true);
select pg_temp.result(current_setting('t.p2'), 'paid');
select is(pg_temp.mails(), 'fitness_paid>mother,owner_fitness>mother', 'the emails are for the parent and Sportech, not for the child');
select is(pg_temp.bell('son@example.com') || ' / ' || pg_temp.bell('mother@example.com'), 'Open for you: Paid / Paid: Paid', 'both get a message');
select results_eq($$ select kind, details ->> 'childName' from public.email_queue_take(20) order by kind $$, $$ values ('fitness_paid', 'Okello'), ('owner_fitness', null) $$, 'only the parent reads the name of the child');
select pg_temp.wipe();

-- Marked as paid
select pg_temp.login('fitness9@example.com');
select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'mother@example.com');
select is(pg_temp.mails() || ' ' || pg_temp.bell('mother@example.com'), 'fitness_given>mother Open for you: Paid', 'a programme that was marked as paid is told too');
select pg_temp.server();
select is((select to_email || ' ' || (details ->> 'programme') from pg_temp.sent('fitness_given')), 'mother@example.com Paid', 'and sent');
select pg_temp.wipe();

-- Paid when it was already open
select set_config('t.p3', pg_temp.buy('stranger@example.com', 'bbbbbbbb-0000-4000-8000-000000000001'), true);
select pg_temp.login('fitness9@example.com');
select public.fitness_give_access('bbbbbbbb-0000-4000-8000-000000000001', 'stranger@example.com');
select pg_temp.server();
select pg_temp.wipe();
select pg_temp.result(current_setting('t.p3'), 'paid');
select is(pg_temp.bell('stranger@example.com') || ' / ' || pg_temp.bell('fitness9@example.com'), 'We will refund your payment: Paid / Refund needed: Paid', 'both sides hear that a refund is needed');
select is((select details ->> 'refundNeeded' from pg_temp.sent('owner_fitness')), 'true', 'also in the email to Sportech');
select pg_temp.wipe();

-- A price on a free programme, and other services
select pg_temp.login('stranger@example.com');
select pg_temp.train('2', 'day-00001');
select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set price_ugx = 5000 where name = 'Free';
select is(pg_temp.mails(), '', 'who keeps a programme needs no message');
select pg_temp.login('stranger@example.com');
select throws_ok($$ insert into public.notifications (user_id, service, kind, title) values (private.app_uid(), 'fitness', 'x', 'x') $$, '42501', null, 'nobody writes messages from the browser');
select throws_ok($$ select private.fitness_checker_ids() $$, '42501', null, 'or reads who checks');

select * from finish();
rollback;
