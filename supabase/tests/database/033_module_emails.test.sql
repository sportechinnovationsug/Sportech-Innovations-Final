-- The emails about a course name the modules and their price.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000003d1', 'learner33@example.com', now());
insert into public.courses (id, title, slug, service_id, publication_status, is_free, modules) values ('c-em', 'ICT', 'ict-em', 'code-academy', 'published', false,
 '[{"id":"late","title":"Networking","year":"Year 1","semester":"Semester 2","priceUgx":35000},{"id":"m1","title":"Literacy","year":"Year 1","semester":"Semester 1","priceUgx":50000},{"id":"m2","title":"Maths","year":"Year 1","semester":"Semester 1","priceUgx":20000}]');
insert into public.lessons (course_id, id, title, year, semester, sort_order, publication_status, module_id) values
 ('c-em', 'a', 'A', 'Year 1', 'Semester 1', 1, 'published', 'm1'), ('c-em', 'b', 'B', 'Year 1', 'Semester 1', 2, 'published', 'm1'),
 ('c-em', 'c', 'C', 'Year 1', 'Semester 1', 3, 'published', 'm2'), ('c-em', 'n', 'N', 'Year 1', 'Semester 2', 4, 'published', 'late');
create function pg_temp.eid() returns text language sql as $$ select '00000000-0000-4000-8000-0000000003d1_c-em' $$;
create function pg_temp.d(k text) returns jsonb language sql as $$ select private.course_email_details(pg_temp.eid(), k) $$;
create function pg_temp.names(k text) returns text language sql as $$ select string_agg(m ->> 'name', ', ' order by n) from jsonb_array_elements(pg_temp.d(k) -> 'modules') with ordinality t(m, n) $$;
create function pg_temp.queued() returns bigint language sql as $$ select count(*) from public.email_queue where source_id = pg_temp.eid() and kind = 'owner_course' $$;

insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, payment_orders)
values (pg_temp.eid(), '00000000-0000-4000-8000-0000000003d1', 'c-em', 'x', 'code-academy', 'pending_payment', '[{"id":"1","status":"requested","scope":"partial_units","unitIds":["n","a","b"],"amountUgx":5}]');
select is(pg_temp.names('course_requested'), 'Module 1: Literacy, Module 3: Networking', 'the chosen modules, with the numbers of the app');
select is(pg_temp.d('owner_course') ->> 'amountUgx', '85000', 'their price comes from the course, not from the browser');
select is(pg_temp.d('owner_course') #>> '{modules,0,priceUgx}', '50000', 'each with its price');
select is(pg_temp.d('owner_course') ->> 'moreUnits', 'false', 'a first request');
select is(pg_temp.queued(), 1::bigint, 'one email waits');
update public.enrolments set payment_orders = '[{"id":"1","status":"requested","scope":"full","unitIds":["a","b","c","n"],"amountUgx":5}]' where id = pg_temp.eid();
select is(pg_temp.d('owner_course') ->> 'amountUgx', '105000', 'the whole course costs its own price');
select is(pg_temp.d('owner_course') -> 'modules', null, 'and names no modules');
update public.enrolments set status = 'active', access_scope = 'partial_units', paid_unit_ids = '["a","b"]', paid_amount_ugx = 50000, payment_orders = '[{"id":"1","status":"paid","paidAt":"2026-12-30T10","scope":"partial_units","unitIds":["a","b"],"amountUgx":50000}]' where id = pg_temp.eid();
select is(pg_temp.names('course_opened'), 'Module 1: Literacy', 'an opened module is named');
select is(pg_temp.d('course_opened') ->> 'moreUnits', 'false', 'as the first one');
update public.enrolments set payment_orders = payment_orders || '[{"id":"2","status":"requested","scope":"partial_units","unitIds":["c"],"amountUgx":20000}]' where id = pg_temp.eid();
select is(pg_temp.names('owner_course') || ' ' || (pg_temp.d('owner_course') ->> 'amountUgx'), 'Module 2: Maths 20000', 'one more module');
select is(pg_temp.queued(), 2::bigint, 'is a second email on the same day');
update public.enrolments set paid_unit_ids = '["a","b","c"]', paid_amount_ugx = 70000, payment_orders = '[{"id":"1","status":"paid","paidAt":"2026-12-30T10","scope":"partial_units","unitIds":["a","b"],"amountUgx":50000},{"id":"2","status":"paid","paidAt":"2026-12-30T11","scope":"partial_units","unitIds":["c"],"amountUgx":20000}]' where id = pg_temp.eid();
select is(pg_temp.names('course_opened') || ' ' || (pg_temp.d('course_opened') ->> 'amountUgx') || ' ' || (pg_temp.d('course_opened') ->> 'moreUnits'), 'Module 2: Maths 20000 true', 'what was paid now, not all payments together');
update public.enrolments set payment_orders = payment_orders || '[{"id":"3","status":"requested","scope":"full","unitIds":["n"],"amountUgx":35000}]' where id = pg_temp.eid();
select is(pg_temp.names('owner_course') || ' ' || (pg_temp.d('owner_course') ->> 'amountUgx'), 'Module 3: Networking 35000', 'everything that is left is only what is left');
-- Modules without prices
update public.courses set modules = '[{"id":"m1","title":"Literacy","year":"Year 1","semester":"Semester 1"},{"id":"late","title":"Networking","year":"Year 1","semester":"Semester 2"}]', price_ugx = 90000 where id = 'c-em';
select is(pg_temp.names('owner_course') || ' ' || (pg_temp.d('owner_course') ->> 'amountUgx'), 'Module 2: Networking 35000', 'without module prices the amount of the request counts');
update public.enrolments set payment_orders = '[{"status":"requested","scope":"partial_units","unitIds":["n"],"amountUgx":900000}]' where id = pg_temp.eid();
select is(pg_temp.d('owner_course') ->> 'amountUgx', null, 'but never more than the course');
update public.enrolments set payment_orders = '[{"status":"requested","scope":"partial_units","unitIds":"n","amountUgx":"x"},5]' where id = pg_temp.eid();
select lives_ok($$ select pg_temp.d('owner_course') $$, 'a strange request does no harm');
select is(private.course_email_details('nothing', 'owner_course'), null, 'an enrolment that is gone sends nothing');
select is((select details ->> 'courseTitle' from public.email_queue_take(20) where kind = 'owner_course' limit 1), 'ICT', 'the queue gives these details to the server');
select ok(not has_function_privilege('authenticated', 'private.course_email_details(text, text)', 'execute') and not has_function_privilege('authenticated', 'public.email_queue_take(integer)', 'execute'), 'browsers cannot call them');
select * from finish();
rollback;
