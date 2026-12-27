-- Task 10.7: a draft course is hidden from everyone who is not part of it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);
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

create or replace function pg_temp.visitor() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true); end $$;
create or replace function pg_temp.uid(p text) returns text language sql security definer as $$ select id::text from auth.users where email = p $$;
create or replace function pg_temp.seen() returns text language sql as $$ select coalesce(string_agg(id, ',' order by id), '') from public.courses $$;
create or replace function pg_temp.ask(p_mail text, p_course text, p_status text) returns void language sql as $$
  insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) values (pg_temp.uid(p_mail) || '_' || p_course, pg_temp.uid(p_mail), p_course, 'x', 'code-academy', p_status) $$;
select pg_temp.adult('new@example.com'); select pg_temp.adult('in@example.com'); select pg_temp.adult('left@example.com'); select pg_temp.adult('paidleft@example.com');
select pg_temp.adult('sportechinnovationsug@gmail.com', 'admin'); select pg_temp.adult('codeadmin@example.com', 'admin'); select pg_temp.adult('shopadmin@example.com', 'admin');
select pg_temp.adult('codeteacher@example.com', 'educator'); select pg_temp.adult('coachteacher@example.com', 'educator');
insert into public.admins (id, email, admin_tier, status, assigned_platforms) select id::text, email, 'admin', 'active', array[case when email like 'code%' then 'sportech-education' else 'sportech-shop' end] from auth.users where email in ('codeadmin@example.com', 'shopadmin@example.com');
update public.profiles set assigned_platforms = array['sportech-education'] where email = 'codeadmin@example.com';
insert into public.educators (id, uid, email, username, display_name, assigned_services, status) select id::text, id::text, email, split_part(email, '@', 1), 'T', array[case when email like 'code%' then 'code-academy' else 'coach-education' end], 'active' from auth.users where email like '%teacher@example.com';
insert into public.courses (id, title, service_id, publication_status, is_free, price_ugx) values
  ('open', 'Open', 'code-academy', 'published', true, 0), ('old', 'Old', 'code-academy', null, true, 0),
  ('dfree', 'Draft free', 'code-academy', 'draft', true, 0), ('dpaid', 'Draft paid', 'code-academy', 'draft', false, 5000);
insert into public.lessons (id, course_id, title, content, sort_order, publication_status) values ('l1', 'open', 'One', 'text', 1, 'published'), ('l2', 'dfree', 'Two', 'secret', 1, 'published'), ('l3', 'dpaid', 'Three', 'secret', 1, 'published');
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, paid_amount_ugx) select id::text || '_dpaid', id::text, 'dpaid', 'x', 'code-academy', case when email = 'in@example.com' then 'active' else 'cancelled' end, case when email = 'left@example.com' then null else 5000 end from auth.users where email in ('in@example.com', 'left@example.com', 'paidleft@example.com');
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) select id::text || '_dfree', id::text, 'dfree', 'x', 'code-academy', 'cancelled' from auth.users where email = 'left@example.com';

-- Visitors and new learners
select pg_temp.visitor();
select is(pg_temp.seen(), 'old,open', 'a visitor sees only courses that are not drafts');
select is((select count(*)::int from public.get_course_lessons('open')), 1, 'and their outline');
select is((select count(*)::int from public.get_course_lessons('dfree')) + (select count(*)::int from public.get_course_lessons('dpaid')), 0, 'but no outline of a draft');
select is((select count(*)::int from public.lessons where course_id = 'dfree'), 0, 'and no lesson of a free draft');
select pg_temp.login('new@example.com');
select is(pg_temp.seen(), 'old,open', 'a learner sees the same');
select is((select count(*)::int from public.lessons where course_id like 'd%') + (select count(*)::int from public.get_course_lessons('dfree')), 0, 'and no draft lessons');
select throws_ok($$ select pg_temp.ask('new@example.com', 'dfree', 'active') $$, '42501', null, 'cannot join a free draft');
select throws_ok($$ select pg_temp.ask('new@example.com', 'dpaid', 'pending_payment') $$, '42501', null, 'cannot send a request for a paid draft');
select lives_ok($$ select pg_temp.ask('new@example.com', 'open', 'active') $$, 'can still join a published course');
select lives_ok($$ select pg_temp.ask('new@example.com', 'old', 'active') $$, 'also one saved before there were drafts');

-- Learners who are or were in it
select pg_temp.login('in@example.com');
select is(pg_temp.seen(), 'dpaid,old,open', 'a learner in the course still sees it');
select is((select content from public.get_course_lessons('dpaid')), 'secret', 'and can read on');
select is((select count(*)::int from public.lessons where course_id = 'dpaid'), 1, 'in both ways');
select pg_temp.login('left@example.com');
select is(pg_temp.seen(), 'old,open', 'a learner who left no longer sees it');
select throws_like($$ update public.enrolments set status = 'active' where id = pg_temp.uid('left@example.com') || '_dfree' $$, '%not open at the moment%', 'and cannot come back to a free draft');
select throws_like($$ update public.enrolments set status = 'pending_payment' where id = pg_temp.uid('left@example.com') || '_dpaid' $$, '%not open at the moment%', 'or ask again for a paid one');
select pg_temp.login('paidleft@example.com');
select is(pg_temp.seen(), 'dpaid,old,open', 'who has paid keeps the right to it');
select lives_ok($$ update public.enrolments set status = 'active' where id = pg_temp.uid('paidleft@example.com') || '_dpaid' $$, 'and can come back');

-- Staff
select pg_temp.login('sportechinnovationsug@gmail.com');
select is(pg_temp.seen(), 'dfree,dpaid,old,open', 'the super admin sees everything');
select lives_ok($$ insert into public.courses (id, title, service_id, publication_status) values ('dnew', 'New', 'coach-education', 'draft') returning id $$, 'and can save a new draft');
select lives_ok($$ insert into public.courses (id, title, service_id, publication_status) values ('dnew', 'New 2', 'coach-education', 'draft') on conflict (id) do update set title = excluded.title $$, 'and save it again');
select lives_ok($$ update public.courses set publication_status = 'published' where id = 'dfree' $$, 'and publish one');
select lives_ok($$ update public.courses set publication_status = 'draft' where id = 'dfree' $$, 'and hide it again');
select pg_temp.login('codeadmin@example.com');
select ok(pg_temp.seen() like '%dfree,%', 'an Education admin sees drafts');
select pg_temp.login('shopadmin@example.com');
select is(pg_temp.seen(), 'old,open', 'a Shop admin does not');
select pg_temp.login('codeteacher@example.com');
select is(pg_temp.seen(), 'dfree,dpaid,old,open', 'an educator sees the drafts of the own academy only');
select is((select content from public.get_course_lessons('dfree')), 'secret', 'with the lessons');
select pg_temp.login('coachteacher@example.com');
select is(pg_temp.seen(), 'dnew,old,open', 'and another academy its own');
select is((select count(*)::int from public.get_course_lessons('dfree')), 0, 'but not the lessons of others');
select * from finish();
rollback;
