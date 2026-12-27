-- Task 10.6b: queue for the order and course emails.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

create or replace function pg_temp.login(p_id uuid, p_email text)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'email', p_email, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.logout()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create or replace function pg_temp.kinds(p_source text) returns text language sql as $$
  select coalesce(string_agg(kind, ',' order by kind), '') from public.email_queue where source_id = p_source $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'real@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
  ('00000000-0000-0000-0000-0000000000c2', 'unconfirmed@example.com', null, '{}');
insert into public.profiles (id, app_uid, email, role, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'real@example.com', 'learner', 'Grace Akello'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'unconfirmed@example.com', 'learner', 'Okello');
insert into public.products (id, name, price, stock_quantity, is_active, slug, sku, category_id, image_url, sport, segment)
  values ('ball', 'Ball', 50000, 100, true, 'ball', 'B1', 'c', 'x', 'football', 'match_equipment');
insert into public.courses (id, title, service_id, publication_status, is_free, price_ugx) values
  ('paid1', 'Real Title', 'code-academy', 'published', false, 60000), ('free1', 'Free One', 'code-academy', 'published', true, 0);

-- An order typed with someone else's address
select pg_temp.login('00000000-0000-0000-0000-0000000000c1', 'real@example.com');
select lives_ok($$ select public.place_order(jsonb_build_object('id', 'o1', 'orderNumber', 'SPT-1', 'customerEmail', 'victim@example.com',
  'customerName', 'Grace Akello', 'customerPhone', '+256700000000', 'deliveryAddress', 'Plot 1', 'district', 'Kampala',
  'items', jsonb_build_array(jsonb_build_object('productId', 'ball', 'quantity', 2)))) $$, 'an order can be placed');
select throws_ok($$ select * from public.email_queue $$, '42501', null, 'the browser cannot read the queue');
select throws_ok($$ insert into public.email_queue (kind, source_id, user_id) values ('order_placed', 'x', 'y') $$, '42501', null, 'or write to it');
select throws_ok($$ select * from public.email_queue_take(5) $$, '42501', null, 'or take emails');
select throws_ok($$ select public.email_queue_done('x', 'sent') $$, '42501', null, 'or mark them as sent');

-- Course requests
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, payment_orders) values
  ('00000000-0000-0000-0000-0000000000c1_paid1', '00000000-0000-0000-0000-0000000000c1', 'paid1', 'Fake title', 'code-academy', 'pending_payment', '[{"status":"requested"}]');
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status) values
  ('00000000-0000-0000-0000-0000000000c1_free1', '00000000-0000-0000-0000-0000000000c1', 'free1', 'Free One', 'code-academy', 'active');
select pg_temp.logout();

select is(pg_temp.kinds('o1'), 'order_placed,owner_order', 'a new order queues one email to the customer and one to Sportech');
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000c1_paid1'), 'course_requested,owner_course', 'so does a course request');
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000c1_free1'), '', 'a free course sends nothing');

create temp table t1 as select * from public.email_queue_take(10);
select is((select count(*)::int from t1), 4, 'the server takes the four emails');
select is((select to_email from t1 where kind = 'order_placed'), 'real@example.com', 'sent to the confirmed sign-in email, not the typed one');
select is((select to_email from t1 where kind = 'owner_order'), null, 'the server decides where Sportech''s own emails go');
select is((select details ->> 'courseTitle' from t1 where kind = 'owner_course'), 'Real Title', 'the course title comes from the course');
select is((select (details ->> 'totalAmount')::numeric from t1 where kind = 'order_placed'), (select total_amount from public.orders where id = 'o1'), 'the total is the order''s total');
select is((select count(*)::int from public.email_queue_take(10)), 0, 'an email being sent is not taken twice');

select public.email_queue_done((select id from t1 where kind = 'order_placed'), 'sent');
select public.email_queue_done((select id from t1 where kind = 'owner_order'), 'retry', 'busy');
select public.email_queue_done((select id from t1 where kind = 'owner_course'), 'refused', 'no');
select results_eq($$ select kind, status from public.email_queue where source_id = 'o1' order by kind $$,
  $$ values ('order_placed', 'sent'), ('owner_order', 'waiting') $$, 'results are recorded');
select is((select status from public.email_queue where kind = 'owner_course'), 'failed', 'a refused email is not tried again');
update public.email_queue set next_try_at = now() where kind = 'owner_order';
select is((select kind from public.email_queue_take(10)), 'owner_order', 'a busy one is tried again later');
update public.email_queue set attempts = 5 where kind = 'owner_order';
select public.email_queue_done((select id from public.email_queue where kind = 'owner_order'), 'retry', 'busy');
select is((select status from public.email_queue where kind = 'owner_order'), 'failed', 'but not for ever');

-- Order steps
update public.orders set order_status = 'confirmed' where id = 'o1';
update public.orders set order_status = 'processing' where id = 'o1';
update public.orders set order_status = 'confirmed' where id = 'o1';
update public.orders set payment_status = 'paid', updated_at = now() where id = 'o1';
select is(pg_temp.kinds('o1'), 'order_confirmed,order_paid,order_placed,order_processing,owner_order', 'each step is emailed once, also when it is changed back and forth');

-- Course opened by an admin, then more units requested
update public.enrolments set status = 'active', access_scope = 'partial_units', paid_amount_ugx = 20000, payment_orders = '[{"status":"paid"}]' where course_id = 'paid1';
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000c1_paid1'), 'course_opened,course_requested,owner_course', 'confirming the payment queues "course open"');
delete from public.email_queue where source_id like '%paid1';
update public.enrolments set payment_orders = '[{"status":"paid"},{"status":"requested"}]' where course_id = 'paid1';
select is(pg_temp.kinds('00000000-0000-0000-0000-0000000000c1_paid1'), 'course_requested,owner_course', 'asking for more units is a new request');
select is((select details ->> 'moreUnits' from public.email_queue_take(20) where kind = 'owner_course'), 'true', 'and is described as more units');

-- No confirmed email
insert into public.orders (id, order_number, customer_id, customer_email, customer_name, customer_phone, delivery_address, district, items, subtotal, delivery_fee, total_amount, order_status)
  values ('o2', 'SPT-2', '00000000-0000-0000-0000-0000000000c2', 'unconfirmed@example.com', 'O', '1', 'x', 'x', '[]', 1, 0, 1, 'pending');
select is((select count(*)::int from public.email_queue_take(20) where kind like 'order%' and details ->> 'orderNumber' = 'SPT-2'), 0, 'an unconfirmed email address gets nothing');

-- Limits
insert into public.orders (id, order_number, customer_id, customer_email, customer_name, customer_phone, delivery_address, district, items, subtotal, delivery_fee, total_amount, order_status)
  select 'm' || g, 'M' || g, '00000000-0000-0000-0000-0000000000c2', 'x', 'O', '1', 'x', 'x', '[]', 1, 0, 1, 'pending' from generate_series(1, 30) g;
select is((select count(*)::int from public.email_queue where user_id like '%c2'), 20, 'one person cannot cause more than 20 emails a day');
select is((select count(*)::int from public.orders where id like 'm%'), 30, 'but every order is still accepted');
insert into public.email_queue (kind, source_id, user_id, status, sent_at) select 'order_paid', 'z' || g, 'z', 'sent', now() from generate_series(1, 300) g;
select is((select count(*)::int from public.email_queue_take(20)), 0, 'nothing more is sent above 300 emails a day');

-- A fault in the queue never stops an order
alter table public.email_queue add constraint broken check (kind <> 'order_cancelled') not valid;
select lives_ok($$ update public.orders set order_status = 'cancelled' where id = 'o2' $$, 'an order still works when the queue fails');

select * from finish();
rollback;
