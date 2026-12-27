-- Task 10.7b: emails about questions sent through the website, and the limits of the form.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

create or replace function pg_temp.visitor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create or replace function pg_temp.ask(p_id text, p_email text, p_subject text default 'Help: Shop orders and delivery') returns void language sql as $$
  insert into public.enquiries (id, name, email, phone, service_id, subject, message, status, created_at)
  values (p_id, 'Grace Akello', p_email, '+256700000000', 'sportech-shop', p_subject, E'Where is my order?\nThank you', 'new', now() - interval '9 days') $$;
create or replace function pg_temp.kinds(p_source text) returns text language sql as $$
  select coalesce(string_agg(kind, ',' order by kind), '') from public.email_queue where source_id = p_source $$;

delete from public.email_queue; delete from public.enquiries;

select pg_temp.visitor();
select lives_ok($$ select pg_temp.ask('q1', 'Grace@example.com') $$, 'a visitor can send a question');
select throws_ok($$ select * from public.email_queue $$, '42501', null, 'but cannot see the emails');
select is((select count(*)::int from public.enquiries), 0, 'or the questions');
select throws_ok($$ select private.mailbox('a@example.com') $$, '42501', null, 'or use the inner functions');
select pg_temp.logout();
select ok((select created_at > now() - interval '1 minute' from public.enquiries where id = 'q1'), 'the date is set by the server, not by the visitor');
select is(pg_temp.kinds('q1'), 'owner_question,question_received', 'Sportech and the person get an email');
select ok(not exists (select 1 from public.email_queue q where q::text ilike '%grace%'), 'the queue holds no names or addresses');

create temp table t1 as select * from public.email_queue_take(10);
select is((select to_email from t1 where kind = 'question_received'), 'Grace@example.com', 'the confirmation goes to the person');
select is((select details from t1 where kind = 'question_received'), '{}'::jsonb, 'and holds nothing that was typed');
select is((select to_email from t1 where kind = 'owner_question'), null, 'the server decides where Sportech''s own email goes');
select is((select details ->> 'message' from t1 where kind = 'owner_question'), E'Where is my order?\nThank you', 'Sportech reads the message');
select is((select details ->> 'email' from t1 where kind = 'owner_question'), 'Grace@example.com', 'and can answer');
select ok((select not (details ? 'lastToday') from t1 where kind = 'owner_question'), 'more emails can follow');

-- A safety concern
select pg_temp.visitor();
select pg_temp.ask('safe', 'worried@example.com', 'Help: Safety and privacy (Report a safety concern)');
select pg_temp.logout();
select is((select details from public.email_queue_take(10) where kind = 'owner_question'), '{"safety": true}'::jsonb, 'a safety concern is not written into an email');

-- One mailbox
select pg_temp.visitor();
select pg_temp.ask('q2', 'grace+two@example.com');
select pg_temp.ask('q3', 'GRACE@example.com');
select pg_temp.ask('q4', 'grace+four@example.com');
select pg_temp.logout();
select is(pg_temp.kinds('q2'), 'owner_question', 'the same mailbox gets no second confirmation that day');
select is(pg_temp.kinds('q3'), 'owner_question', 'also when the address is written in capitals');
select pg_temp.visitor();
select lives_ok($$ select pg_temp.ask('q5', 'grace@example.com') $$, 'five messages a day are fine');
select throws_ok($$ select pg_temp.ask('q6', 'grace+six@example.com') $$, '42501', 'We received many messages today. Please try again tomorrow, or write to us by email.', 'a sixth is refused');
select lives_ok($$ select pg_temp.ask('q7', 'other@example.com') $$, 'other people can still write');
select throws_ok($$ insert into public.enquiries (id, name, email, service_id, message, status) values ('bad', 'x', 'y@example.com', 'general', 'x', 'archived') $$, '42501', null, 'the old rules still count');
select pg_temp.logout();

-- Many people on one day (7 questions so far)
do $$ begin
  perform pg_temp.visitor();
  for i in 1..60 loop perform pg_temp.ask('m' || i, 'person' || i || '@example.com'); end loop;
  perform pg_temp.logout();
end $$;
select is((select count(*)::int from public.email_queue where kind = 'owner_question'), 30, 'at most 30 emails a day to Sportech');
select is((select count(*)::int from public.email_queue where kind = 'question_received'), 40, 'and at most 40 confirmations');
select is((select count(*)::int from public.enquiries), 67, 'every question itself is kept');
do $$ begin
  perform pg_temp.visitor();
  for i in 61..193 loop perform pg_temp.ask('m' || i, 'person' || i || '@example.com'); end loop;
  perform pg_temp.logout();
end $$;
select pg_temp.visitor();
select throws_ok($$ select pg_temp.ask('m200', 'late@example.com') $$, '42501', null, 'no more than 200 questions a day');
select pg_temp.logout();
select lives_ok($$ select pg_temp.ask('server', 'late@example.com') $$, 'the server itself has no limit');

-- The last email of the day says so; a deleted question and a strange address send nothing
update public.email_queue set created_at = created_at + case when source_id = 'm23' then interval '1 second' else interval '0' end where kind = 'owner_question';
select is((select count(*)::int from public.email_queue q where kind = 'owner_question' and source_id = 'm23'), 1, 'the thirtieth question');
update public.email_queue set status = 'sent', sent_at = now() where source_id <> 'm23' or kind <> 'owner_question';
update public.email_queue set sent_at = now() - interval '2 days' where sent_at is not null;
select is((select details ->> 'lastToday' from public.email_queue_take(20)), 'true', 'the thirtieth email says that there can be more');
delete from public.email_queue; delete from public.enquiries;
select pg_temp.ask('odd', 'not an address');
select is(pg_temp.kinds('odd'), 'owner_question', 'a strange address gets no confirmation');
delete from public.enquiries;
select is((select count(*)::int from public.email_queue_take(10)), 0, 'nothing is sent about a deleted question');

select * from finish();
rollback;
