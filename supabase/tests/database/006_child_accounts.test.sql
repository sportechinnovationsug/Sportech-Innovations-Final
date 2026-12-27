-- Task 10.5c: the parent stays in charge of a child's account.
begin;
create extension if not exists pgtap with schema extensions;
select plan(72);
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

-- The child
select pg_temp.server();
select is(public.parent_rules_run() ->> 'closed', '0', 'the timer closes nothing without a reason');
select is((select child_user_id::text from public.parent_requests), current_setting('t.sonid'), 'the timer links the account');
select pg_temp.login('son@example.com');
select results_eq($$ select * from public.my_account_rules() $$, $$ values (true, false) $$, 'the pages know it is a child without chat');
select lives_ok($$ insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) values (current_setting('t.sonid') || '_f1', current_setting('t.sonid'), 'f1', 'x', 'code-academy', 'active') $$, 'the child learns');
select pg_temp.server();
update auth.users set email = 'new@example.com' where id::text = current_setting('t.sonid');
select pg_temp.login('new@example.com');
select is(public.confirm_my_age('1990-01-01'), 'child', 'a new email address does not make a child an adult');
select throws_ok($$ select public.close_child_account(current_setting('t.son')) $$, '42501', null, 'the child cannot use the parent''s functions');
select throws_ok($$ select public.renew_child_consent(current_setting('t.son'), true, 'v2') $$, '42501', null, 'or renew the permission');
select throws_ok($$ select public.set_child_chat(current_setting('t.son'), true) $$, '42501', null, 'or allow chat');
select is((select count(*)::int from public.my_children()), 0, 'or see the request');

-- Another adult
select pg_temp.login('stranger@example.com');
select results_eq($$ select * from public.my_account_rules() $$, $$ values (false, true) $$, 'an adult has no limits');
select is((select count(*)::int from public.my_children()), 0, 'another adult sees no children');
select throws_ok($$ select public.close_child_account(current_setting('t.son')) $$, '42501', null, 'and cannot close');
select throws_ok($$ select public.renew_child_consent(current_setting('t.son'), true, 'v2') $$, '42501', null, 'or renew');
select throws_ok($$ select public.set_child_chat(current_setting('t.son'), true) $$, '42501', null, 'or change chat');
select throws_ok($$ select public.parent_rules_run() $$, '42501', null, 'the timer is for the server only');

-- The parent
select pg_temp.login('mother@example.com');
select results_eq($$ select child_name, status, has_account, allow_chat, renew_now, may_reopen from public.my_children() $$, $$ values ('Okello', 'approved', true, false, false, false) $$, 'the parent sees the child');
select lives_ok($$ select public.set_child_chat(current_setting('t.son'), true) $$, 'and allows messages');
select throws_ok($$ select public.renew_child_consent(current_setting('t.son'), true, 'v2') $$, '42501', null, 'renewing is not possible long before the end');
select pg_temp.login('new@example.com');
select results_eq($$ select * from public.my_account_rules() $$, $$ values (true, true) $$, 'the child may write now');

-- Withdrawing
select pg_temp.login('mother@example.com');
select lives_ok($$ select public.close_child_account(current_setting('t.son')) $$, 'the parent withdraws');
select throws_ok($$ select public.close_child_account(current_setting('t.son')) $$, '42501', null, 'only once');
select results_eq($$ select status, may_reopen, delete_on::date from public.my_children() $$, $$ values ('closed', true, (now() + interval '30 days')::date) $$, 'the parent sees when it is deleted');
select pg_temp.server();
select ok((select banned_until > now() + interval '1 year' from auth.users where id::text = current_setting('t.sonid')), 'the child cannot sign in');
select is((select count(*)::int from auth.sessions where user_id::text = current_setting('t.sonid')), 0, 'and open sessions end');
select results_eq($$ select kind, to_email, details ->> 'closeReason' from public.email_queue_take(5) $$, $$ values ('parent_closed', 'mother@example.com', 'withdrawn') $$, 'the parent gets a confirmation');
select is(public.parent_child_may_join('son@example.com', pg_temp.d('14 years')), false, 'and the child cannot sign up again');
select pg_temp.login('new@example.com');
select is(public.my_age_confirmed(), false, 'a sign-in that is still open has no access');
select throws_like($$ select public.confirm_my_age('1990-01-01') $$, '%account is closed%', 'and cannot claim to be an adult');
select throws_ok($$ insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) values (current_setting('t.sonid') || '_f2', current_setting('t.sonid'), 'f2', 'x', 'code-academy', 'active') $$, '42501', null, 'or do anything');
select is(private.is_not_suspended(), false, 'the access rules treat it as blocked');

-- Opening again
select pg_temp.login('mother@example.com');
select throws_like($$ select public.renew_child_consent(current_setting('t.son'), false, 'v2') $$, '%tick%', 'opening again needs a new agreement');
select lives_ok($$ select public.renew_child_consent(current_setting('t.son'), true, 'v2') $$, 'the parent changes their mind');
select pg_temp.server();
select ok((select banned_until is null from auth.users where id::text = current_setting('t.sonid')), 'the child can sign in again');
select results_eq($$ select jsonb_path_query_array(consent_log, '$[*].what')::text, consent_version from public.parent_requests $$, $$ values ('["chat", "withdrawn", "opened again"]', 'v2') $$, 'every step is recorded');

-- One year
update public.parent_requests set valid_until = now() + interval '29 days';
delete from public.email_queue;
select is(public.parent_rules_run() ->> 'reminded', '1', 'a reminder 30 days before the end');
select is(public.parent_rules_run() ->> 'reminded', '0', 'only one');
select is((select kind || ' ' || to_email from public.email_queue_take(5)), 'parent_renew mother@example.com', 'to the parent');
update public.parent_requests set valid_until = now() + interval '6 days';
select is(public.parent_rules_run() ->> 'reminded', '1', 'and one more in the last week');
select pg_temp.login('mother@example.com');
select is((select renew_now from public.my_children()), true, 'the parent can renew now');
select lives_ok($$ select public.renew_child_consent(current_setting('t.son'), true, 'v2') $$, 'and does');
select is((select valid_until::date from public.my_children()), (now() + interval '1 year')::date, 'for one more year');
select pg_temp.server();
update public.parent_requests set valid_until = now() - interval '1 minute';
select pg_temp.login('new@example.com');
select is(public.my_age_confirmed(), false, 'without renewal the access ends on time');
select pg_temp.server();
select is(public.parent_rules_run() ->> 'closed', '1', 'and the account closes');
select is((select close_reason from public.parent_requests), 'expired', 'as expired');

-- Deleting
insert into public.notifications (id, user_id, service, kind, title) values ('n1', current_setting('t.sonid'), 'education', 'course', 'x');
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) select pg_temp.uid('stranger@example.com') || '_f1', pg_temp.uid('stranger@example.com'), 'f1', 'x', 'code-academy', 'active';
update public.parent_requests set closed_at = now() - interval '29 days';
select is(public.parent_rules_run() ->> 'deleted', '0', 'nothing is deleted before 30 days');
update public.parent_requests set closed_at = now() - interval '31 days';
select is(public.parent_rules_run() ->> 'deleted', '1', 'then the child is deleted');
select is((select count(*)::int from auth.users where id::text = current_setting('t.sonid')), 0, 'the account');
select is((select count(*)::int from public.profiles where app_uid = current_setting('t.sonid')), 0, 'the profile');
select is((select count(*)::int from public.enrolments where user_id = current_setting('t.sonid')) + (select count(*)::int from public.notifications where user_id = current_setting('t.sonid')), 0, 'the work');
select is((select count(*)::int from public.parent_requests), 0, 'and the request');
select is((select count(*)::int from public.enrolments), 1, 'nobody else''s work is touched');
select is((select count(*)::int from auth.users), 3, 'and no other account');

-- 18
select set_config('t.big', pg_temp.child('big@example.com', 'mother@example.com', '17 years 364 days'), true);
select is(public.parent_rules_run() ->> 'grown', '0', 'not before the birthday');
update public.parent_requests set child_birth_date = pg_temp.d('18 years'), valid_until = now() - interval '1 day';
select is(public.parent_rules_run() ->> 'grown', '1', 'on the 18th birthday the parent''s part ends');
select bag_eq($$ select kind, to_email from public.email_queue_take(9) $$, $$ values ('parent_grown', 'mother@example.com'), ('child_grown', 'big@example.com') $$, 'both are told');
select ok((select banned_until is null from auth.users where email = 'big@example.com'), 'the account stays open');
select pg_temp.login('mother@example.com');
select is((select count(*)::int from public.my_children()), 0, 'the parent no longer sees it');
select throws_ok($$ select public.close_child_account(current_setting('t.big')) $$, '42501', null, 'or can close it');
select pg_temp.login('big@example.com');
select is(public.my_age_confirmed(), false, 'the person is asked themselves');
select is(public.confirm_my_age(pg_temp.d('18 years')), 'adult', 'and agrees as an adult');
select results_eq($$ select * from public.my_account_rules() $$, $$ values (false, true) $$, 'without limits');
select pg_temp.server();
update public.parent_requests set closed_at = now() - interval '8 days';
select public.parent_rules_run();
select is((select count(*)::int from public.parent_requests), 0, 'the request is deleted a week later');
select ok(pg_temp.uid('big@example.com') is not null, 'the account is not');

-- Sportech closes for a parent; a parent leaves; a waiting request is withdrawn
select set_config('t.c3', pg_temp.child('c3@example.com', 'stranger@example.com'), true);
select pg_temp.login('sportechinnovationsug@gmail.com');
select lives_ok($$ select public.close_child_account(current_setting('t.c3')) $$, 'an administrator closes it for a parent');
select results_eq($$ select status, delete_on is not null from public.parent_requests_list() $$, $$ values ('closed', true) $$, 'and sees it in the list');
select pg_temp.server();
select set_config('t.c4', pg_temp.child('c4@example.com', 'mother@example.com'), true);
delete from auth.users where email = 'mother@example.com';
select is(public.parent_rules_run() ->> 'closed', '1', 'a parent who leaves closes the child''s account');
select is((select close_reason from public.parent_requests where id = current_setting('t.c4')), 'parent_left', 'with that reason');
select set_config('t.c5', pg_temp.child('c5@example.com', 'stranger@example.com'), true);
select public.parent_rules_run();
delete from auth.users where email = 'c5@example.com';
select public.parent_rules_run();
select is((select close_reason from public.parent_requests where id = current_setting('t.c5')), 'child_left', 'a child who deletes the account is forgotten too');
insert into public.parent_requests (id, parent_email, status, parent_user_id, child_name, child_email, consented_at) select 'w1', email, 'waiting', id, 'W', 'w@example.com', now() from auth.users where email = 'stranger@example.com';
select pg_temp.login('stranger@example.com');
select lives_ok($$ select public.close_child_account('w1') $$, 'a request that waits can be withdrawn');
select pg_temp.server();
select is((select count(*)::int from public.parent_requests where id = 'w1'), 0, 'and is gone at once');
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.my_children() $$, '42501', null, 'visitors have no access');
select throws_ok($$ select * from public.my_account_rules() $$, '42501', null, 'to anything');
select * from finish();
rollback;
