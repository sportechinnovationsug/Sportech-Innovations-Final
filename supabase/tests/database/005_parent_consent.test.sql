-- Task 10.5b: children join only with a parent's consent.
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);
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
select pg_temp.adult('mother@example.com'); select pg_temp.adult('stranger@example.com');
select pg_temp.adult('sportechinnovationsug@gmail.com', 'admin'); select pg_temp.adult('shopadmin@example.com', 'admin');
insert into public.admins (id, email, admin_tier, status, assigned_platforms) select id::text, email, 'admin', 'active', array['sportech-shop'] from auth.users where email = 'shopadmin@example.com';
insert into public.courses (id, title, service_id, publication_status, is_free, price_ugx) values ('f1', 'Free', 'code-academy', 'published', true, 0), ('p1', 'Paid', 'code-academy', 'published', false, 5000);
insert into public.products (id, name, price, stock_quantity, is_active, slug, sku, category_id, image_url, sport, segment) values ('ball', 'Ball', 50000, 5, true, 'ball', 'B1', 'c', 'x', 'football', 'match_equipment');

-- Asking
select pg_temp.server();
select lives_ok($$ select public.parent_request_ask(' Mother@Example.com ') $$, 'the server can ask a parent');
select results_eq($$ select parent_email, status, child_name, child_email from public.parent_requests $$, $$ values ('mother@example.com', 'asked', null::text, null::text) $$, 'only the parent''s email is saved');
select lives_ok($$ select public.parent_request_ask('mother@example.com') $$, 'asking again is accepted quietly');
select is((select count(*)::int from public.email_queue where kind = 'parent_ask'), 1, 'but sends no second email the same day');
select throws_ok($$ select public.parent_request_ask('not an email') $$, '22023', null, 'a wrong address is refused');
select results_eq($$ select kind, to_email from public.email_queue_take(5) $$, $$ values ('parent_ask', 'mother@example.com') $$, 'the email goes to the parent');
update public.parent_requests set last_asked_at = now() - interval '2 days', asks = 3;
delete from public.email_queue;
select public.parent_request_ask('mother@example.com');
select is((select count(*)::int from public.email_queue), 0, 'never more than three emails for one request');

-- Who can see and use it
select pg_temp.login('stranger@example.com');
select is((select count(*)::int from public.my_parent_requests()), 0, 'another adult does not see the request');
select throws_ok($$ select * from public.parent_requests $$, '42501', null, 'nobody can read the table');
select throws_ok($$ select public.parent_request_ask('x@example.com') $$, '42501', null, 'the browser cannot ask directly');
select throws_ok($$ select public.parent_child_may_join('x@example.com', '2012-01-01') $$, '42501', null, 'or check children');
select throws_ok($$ select * from public.parent_requests_list() $$, '42501', null, 'an ordinary person cannot see the list');

create or replace function pg_temp.agree(p_agreed boolean default true, p_dob date default pg_temp.d('14 years'), p_child text default 'son@example.com', p_phone text default '+256 700 000 000', p_rel text default 'parent') returns void language sql as $$
  select public.give_parent_consent((select current_setting('t.req')), 'Grace Akello', p_phone, p_rel, 'Okello James', p_dob, p_child, false, p_agreed, '2026-12') $$;
select pg_temp.server(); select set_config('t.req', (select id from public.parent_requests), true);
select pg_temp.login('stranger@example.com');
select throws_like($$ select pg_temp.agree() $$, '%no longer open%', 'another adult cannot agree');
select pg_temp.login('mother@example.com');
select is((select count(*)::int from public.my_parent_requests()), 1, 'the parent sees it');
select throws_like($$ select pg_temp.agree(false) $$, '%tick%', 'consent must be given');
select throws_like($$ select pg_temp.agree(true, pg_temp.d('18 years')) $$, '%under 18%', 'not for adults');
select throws_like($$ select pg_temp.agree(true, pg_temp.d('14 years'), 'mother@example.com') $$, '%cannot be used%', 'the child needs an own email');
select throws_like($$ select pg_temp.agree(true, pg_temp.d('14 years'), 'stranger@example.com') $$, '%cannot be used%', 'not one that already has an account');
select throws_like($$ select pg_temp.agree(true, pg_temp.d('14 years'), 'son@example.com', 'abc') $$, '%phone%', 'a phone number is needed');
select throws_like($$ select pg_temp.agree(true, pg_temp.d('14 years'), 'son@example.com', '0700000000', 'friend') $$, '%parent or guardian%', 'only a parent or guardian');
select lives_ok($$ select pg_temp.agree() $$, 'the parent agrees');
select throws_like($$ select pg_temp.agree() $$, '%cannot be used%', 'only once');

-- Not yet approved
select pg_temp.server();
select is(public.parent_child_may_join('son@example.com', pg_temp.d('14 years')), false, 'the child cannot join before Sportech approves');
select is((select kind from public.email_queue_take(5)), 'owner_parent', 'Sportech is told');

-- Deciding
select pg_temp.login('shopadmin@example.com');
select throws_ok($$ select * from public.parent_requests_list() $$, '42501', null, 'a Shop admin cannot see children');
select throws_ok($$ select public.decide_parent_request(current_setting('t.req'), true, true) $$, '42501', null, 'or decide');
select pg_temp.login('mother@example.com');
select throws_ok($$ select public.decide_parent_request(current_setting('t.req'), true, true) $$, '42501', null, 'nor can the parent');
select pg_temp.login('sportechinnovationsug@gmail.com');
select results_eq($$ select child_name, child_age, parent_phone from public.parent_requests_list() $$, $$ values ('Okello James', 14, '+256 700 000 000') $$, 'the super admin sees whom to phone');
select throws_like($$ select public.decide_parent_request(current_setting('t.req'), true, false) $$, '%phone the parent%', 'no approval without a call');
select lives_ok($$ select public.decide_parent_request(current_setting('t.req'), true, true) $$, 'approved after the call');
select throws_ok($$ select public.decide_parent_request(current_setting('t.req'), false, true) $$, '42501', null, 'a decision is final');

-- The child
select pg_temp.server();
select is(public.parent_child_may_join('Son@example.com', pg_temp.d('14 years')), true, 'now the child may join');
select is(public.parent_child_may_join('son@example.com', pg_temp.d('13 years')), false, 'only with the date the parent gave');
insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ('son@example.com', now(), '{}');
insert into public.profiles (id, app_uid, email, role) select id, id::text, email, 'learner' from auth.users where email = 'son@example.com';
select set_config('t.son', (select id::text from auth.users where email = 'son@example.com'), true);
select pg_temp.login('son@example.com');
select is(public.my_age_confirmed(), true, 'the child''s account is open');
select is(public.confirm_my_age('1990-01-01'), 'child', 'and cannot become an adult by typing another date');
select lives_ok($$ insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) values (current_setting('t.son') || '_f1', current_setting('t.son'), 'f1', 'x', 'code-academy', 'active') $$, 'the child can join a free course');
select throws_like($$ select public.place_order('{"customerName":"A","customerPhone":"+256700000000","deliveryAddress":"P","district":"K","items":[{"productId":"ball","quantity":1}]}'::jsonb) $$, '%parent or guardian%', 'but cannot order');
select throws_like($$ insert into public.podcast_topic_proposals (id, title, proposed_by, status) values ('t1', 'Hello', current_setting('t.son'), 'pending') $$, '%not allowed writing%', 'or write without permission');
select is((select count(*)::int from public.my_parent_requests()), 0, 'or act as a parent');
select pg_temp.server();
select throws_like($$ select * from public.payment_start(current_setting('t.son'), 'course_enrolment', 'p1', 'live') $$, '%parent or guardian%', 'or pay');

-- The parent's account is deleted: the child's access closes
delete from auth.users where email = 'mother@example.com';
select pg_temp.login('son@example.com');
select is(public.my_age_confirmed(), false, 'no parent, no access');

-- Refusing and forgetting
select pg_temp.server();
select public.parent_request_ask('stranger@example.com');
select set_config('t.req', (select id from public.parent_requests where parent_email = 'stranger@example.com'), true);
select pg_temp.login('stranger@example.com');
select lives_ok($$ select pg_temp.agree(true, pg_temp.d('10 years'), 'girl@example.com') $$, 'a second parent agrees');
select pg_temp.login('sportechinnovationsug@gmail.com');
select lives_ok($$ select public.decide_parent_request(current_setting('t.req'), false, true) $$, 'and is refused');
select pg_temp.server();
select results_eq($$ select child_name, child_email, child_birth_date, parent_phone from public.parent_requests where parent_email = 'stranger@example.com' $$, $$ values (null::text, null::text, null::date, null::text) $$, 'nothing about the child is kept');
update public.parent_requests set decided_at = now() - interval '8 days' where status = 'refused';
insert into public.parent_requests (parent_email, created_at) values ('old@example.com', now() - interval '8 days');
insert into public.parent_requests (parent_email, status, consented_at) values ('slow@example.com', 'waiting', now() - interval '31 days');
select count(*) from public.email_queue_take(20);
select is((select count(*)::int from public.parent_requests where status <> 'approved'), 0, 'old requests are deleted by themselves');
select public.parent_request_ask('stranger@example.com');
select set_config('t.req', (select id from public.parent_requests where parent_email = 'stranger@example.com'), true);
select pg_temp.login('stranger@example.com');
select public.decline_parent_request(current_setting('t.req'));
select is((select count(*)::int from public.my_parent_requests()), 0, 'a parent can say no and it is gone');
select pg_temp.server();
insert into public.parent_requests (parent_email) select 'p' || g || '@example.com' from generate_series(1, 50) g;
select throws_ok($$ select public.parent_request_ask('one-more@example.com') $$, '53400', null, 'at most 50 new requests a day');
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.my_parent_requests() $$, '42501', null, 'visitors have no access');
select * from finish();
rollback;
