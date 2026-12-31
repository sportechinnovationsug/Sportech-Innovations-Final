-- =====================================================================
-- Access & service-isolation tests (run with: npx supabase test db)
-- Each block signs in as a role and checks what it can and cannot do.
-- "PARITY GAP" tests assert today's Firestore behaviour; when a roadmap
-- task closes the gap, flip the assertion.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

-- ---------------------------------------------------------------------
-- Fixtures (created as the trusted migration role)
-- ---------------------------------------------------------------------
create or replace function pg_temp.mk_user(p_id uuid, p_email text, p_verified boolean default true)
returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  values (p_id, p_email, case when p_verified then now() end, '{}', '{"sportech_signup":{"adult":"yes"}}', 'authenticated', 'authenticated');
$$;

create or replace function pg_temp.login(p_id uuid, p_email text)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'email', p_email, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create or replace function pg_temp.logout()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create or replace function pg_temp.as_anon()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;

select pg_temp.mk_user('00000000-0000-0000-0000-000000000001', 'learner@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000002', 'customer2@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000003', 'shopadmin@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000004', 'podadmin@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000005', 'eduadmin@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000006', 'educator@example.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000007', 'sportechinnovationsug@gmail.com');
select pg_temp.mk_user('00000000-0000-0000-0000-000000000008', 'legacy@example.com');

-- Profiles for staff and a migrated (legacy Firebase uid) learner
insert into public.profiles (id, app_uid, email, role) values
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', 'shopadmin@example.com', 'admin'),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', 'podadmin@example.com', 'admin'),
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005', 'eduadmin@example.com', 'admin'),
  ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000006', 'educator@example.com', 'educator');
insert into public.profiles (id, app_uid, legacy_firebase_uid, email, role) values
  ('00000000-0000-0000-0000-000000000008', 'FbLegacyUid123', 'FbLegacyUid123', 'legacy@example.com', 'learner');

insert into public.admins (id, email, admin_tier, status, assigned_platforms, assigned_services) values
  ('00000000-0000-0000-0000-000000000003', 'shopadmin@example.com', 'admin', 'active', array['sportech-shop'], null),
  ('00000000-0000-0000-0000-000000000004', 'podadmin@example.com', 'admin', 'active', array['sportech-podcast'], null),
  ('00000000-0000-0000-0000-000000000005', 'eduadmin@example.com', 'admin', 'active', array['sportech-education'], array['code-academy']);
insert into public.educators (id, email, status, assigned_services) values
  ('00000000-0000-0000-0000-000000000006', 'educator@example.com', 'active', array['code-academy']);

insert into public.courses (id, title, service_id, publication_status, is_free, price_ugx) values
  ('free-course', 'Free', 'code-academy', 'published', true, 0),
  ('paid-course', 'Paid', 'code-academy', 'published', false, 100000),
  ('coach-course', 'Coach', 'coach-education', 'published', true, 0);

insert into public.products (id, name, slug, sport, segment, image_url, price, stock_quantity, sku, is_active) values
  ('boots', 'Boots', 'boots', 'football', 'match_equipment', 'https://x/b.png', 150000, 5, 'B1', true),
  ('gel', 'Gel', 'gel', 'running', 'recovery_gear', 'https://x/g.png', 5000, 2, 'G1', true);

insert into public.enquiries (id, name, email, service_id, message) values
  ('enq1', 'Visitor', 'v@example.com', 'code-academy', 'Hello');

insert into public.news_articles (id, title, slug, template_type, category_id, category_name, summary, body,
  author_name, read_time_minutes, published_at_label, is_featured, publication_status, sort_order) values
  ('draft-news', 'Draft', 'draft', 'standard', 'c', 'C', 's', 'b', 'A', 1, 'Today', false, 'draft', 1);

insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title,
  service_id, status, issued_at, issued_by, security_fingerprint) values
  ('CERT-1', 'CERT-1', 'FbLegacyUid123', 'LEGACY', 'free-course', 'Free', 'code-academy', 'active',
   '2026-01-01T00:00:00.000Z', 'admin', 'fp');

-- =====================================================================
-- 1. Identity & self-escalation
-- =====================================================================
select pg_temp.login('00000000-0000-0000-0000-000000000001', 'learner@example.com');

select lives_ok($$
  insert into public.profiles (id, app_uid, email, role)
  values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'learner@example.com', 'learner')
$$, 'learner can create own profile');

select throws_ok($$
  insert into public.profiles (id, app_uid, email, role)
  values ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'x@example.com', 'learner')
$$, '42501', null, 'learner cannot create a profile for someone else');

select throws_ok($$
  update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000001'
$$, '42501', null, 'learner cannot promote self to admin');

select throws_ok($$
  update public.profiles set assigned_platforms = array['all'] where id = '00000000-0000-0000-0000-000000000001'
$$, '42501', null, 'learner cannot assign platforms to self');

select lives_ok($$
  update public.profiles set display_name = 'New Name', district = 'Kampala' where id = '00000000-0000-0000-0000-000000000001'
$$, 'learner can edit own ordinary profile fields');

select is((select count(*)::int from public.profiles), 1, 'learner sees only own profile');
select is((select count(*)::int from public.admins), 0, 'learner cannot read admin records');

-- Legacy user keeps Firebase uid as app identity
select pg_temp.login('00000000-0000-0000-0000-000000000008', 'legacy@example.com');
select is((select private.app_uid()), 'FbLegacyUid123', 'migrated user acts with their original Firebase uid');
select is((select count(*)::int from public.certificates), 1, 'migrated user still sees certificates issued to Firebase uid');

-- =====================================================================
-- 2. Education
-- =====================================================================
select pg_temp.login('00000000-0000-0000-0000-000000000001', 'learner@example.com');

select lives_ok($$
  insert into public.enrolments (id, user_id, course_id, service_id, status)
  values ('00000000-0000-0000-0000-000000000001_free-course', '00000000-0000-0000-0000-000000000001',
          'free-course', 'code-academy', 'active')
$$, 'learner can enrol in a free course');

select throws_ok($$
  insert into public.enrolments (id, user_id, course_id, service_id, status, paid_amount_ugx)
  values ('00000000-0000-0000-0000-000000000001_paid-course', '00000000-0000-0000-0000-000000000001',
          'paid-course', 'code-academy', 'active', 0)
$$, '42501', null, 'learner cannot activate a paid course without the full amount');

select lives_ok($$
  insert into public.enrolments (id, user_id, course_id, service_id, status, paid_amount_ugx, access_scope)
  values ('00000000-0000-0000-0000-000000000001_paid-course', '00000000-0000-0000-0000-000000000001',
          'paid-course', 'code-academy', 'active', 100000, 'full')
$$, 'PARITY GAP (S1-12): self-declared full payment unlocks a paid course');

select lives_ok($$
  insert into public.progress (id, user_id, course_id, lesson_id, completion_status)
  values ('00000000-0000-0000-0000-000000000001_free-course_l1', '00000000-0000-0000-0000-000000000001',
          'free-course', 'l1', 'in_progress')
$$, 'enrolled learner can record progress');

select throws_ok($$
  insert into public.progress (id, user_id, course_id, lesson_id)
  values ('00000000-0000-0000-0000-000000000001_coach-course_l1', '00000000-0000-0000-0000-000000000001',
          'coach-course', 'l1')
$$, '42501', null, 'learner cannot record progress without enrolment');

select is((select count(*)::int from public.certificates), 0,
  'learner cannot list other people''s certificates');
select is((select count(*)::int from public.get_public_certificate('CERT-1')), 1,
  'anyone can verify a certificate by id (QR code)');

-- Educator scope
reset role;
insert into public.lessons (course_id, id, title, publication_status) values ('free-course', 'mat-place', 'Place', 'draft'), ('coach-course', 'mat-place', 'Place', 'draft');
select pg_temp.login('00000000-0000-0000-0000-000000000006', 'educator@example.com');
select lives_ok($$
  insert into public.learning_materials (id, course_id, service_id, title, type, publication_status,
    approval_status, submitted_by_id, lesson_id)
  values ('mat-ok', 'free-course', 'code-academy', 'Notes', 'document', 'draft', 'pending_approval',
          '00000000-0000-0000-0000-000000000006', 'mat-place')
$$, 'educator can submit material for own academy (pending approval)');

select throws_ok($$
  insert into public.learning_materials (id, course_id, service_id, title, type, publication_status,
    approval_status, submitted_by_id, lesson_id)
  values ('mat-bad', 'coach-course', 'coach-education', 'Notes', 'document', 'draft', 'pending_approval',
          '00000000-0000-0000-0000-000000000006', 'mat-place')
$$, '42501', null, 'educator cannot submit material outside assigned academy');

select throws_ok($$
  insert into public.learning_materials (id, course_id, service_id, title, type, publication_status,
    approval_status, submitted_by_id, lesson_id)
  values ('mat-pub', 'free-course', 'code-academy', 'Notes', 'document', 'published', 'approved',
          '00000000-0000-0000-0000-000000000006', 'mat-place')
$$, '42501', null, 'educator cannot self-publish material');

-- Education admin scoped to code-academy
select pg_temp.login('00000000-0000-0000-0000-000000000005', 'eduadmin@example.com');
select lives_ok($$
  insert into public.courses (id, title, service_id) values ('new-code', 'X', 'code-academy')
$$, 'Code Academy admin can create a Code Academy course');
select throws_ok($$
  insert into public.courses (id, title, service_id) values ('new-coach', 'X', 'coach-education')
$$, '42501', null, 'Code Academy admin cannot create a Coach Education course');

-- =====================================================================
-- 3. Shop
-- =====================================================================
select pg_temp.login('00000000-0000-0000-0000-000000000001', 'learner@example.com');

select throws_ok($$
  insert into public.orders (id, order_number, customer_id, customer_email, customer_name, customer_phone,
    delivery_address, district, items, subtotal, delivery_fee, total_amount, order_status)
  values ('o-direct', 'N', '00000000-0000-0000-0000-000000000001', 'e', 'n', 'p', 'a', 'd', '[]', 1, 0, 1, 'pending')
$$, '42501', null, 'customers cannot write orders directly');

-- RLS silently skips rows the caller may not update (the data layer turns
-- "0 rows changed" into a permission error, like Firestore).
update public.products set stock_quantity = 0 where id = 'boots';
select is((select stock_quantity from public.products where id = 'boots'), 5,
  'customers cannot change product stock');

select is(
  (select (public.place_order(jsonb_build_object(
     'id', 'order-1', 'orderNumber', 'SPT-TEST-1',
     'customerName', 'Learner', 'customerPhone', '0700', 'customerEmail', 'learner@example.com',
     'deliveryAddress', 'Plot 1', 'district', 'Jinja Sports Hub', 'fulfillmentType', 'delivery',
     'items', '[{"productId":"boots","quantity":2,"unitPrice":1},{"productId":"gel","quantity":1}]',
     'subtotal', 3, 'deliveryFee', 0, 'totalAmount', 3))).total_amount),
  323000::numeric,
  'place_order ignores client prices and charges catalogue price + zone delivery fee');

select is((select stock_quantity from public.products where id = 'boots'), 3,
  'place_order decrements stock');

select throws_ok($$
  select public.place_order(jsonb_build_object('customerName','L','customerPhone','1','deliveryAddress','a',
    'district','Jinja Sports Hub','items','[{"productId":"gel","quantity":1},{"productId":"gel","quantity":1}]'))
$$, '22023', null, 'place_order checks stock cumulatively per product');

select throws_ok($$
  select public.place_order(jsonb_build_object('customerId','someone-else','customerName','L',
    'customerPhone','1','deliveryAddress','a','district','x','items','[{"productId":"gel","quantity":1}]'))
$$, '42501', null, 'place_order refuses to act for another customer');

select is((select count(*)::int from public.orders), 1, 'customer sees own order');

select pg_temp.login('00000000-0000-0000-0000-000000000002', 'customer2@example.com');
select is((select count(*)::int from public.orders), 0, 'another customer cannot see that order');

-- =====================================================================
-- 4. Cross-service isolation between platform admins
-- =====================================================================
select pg_temp.login('00000000-0000-0000-0000-000000000003', 'shopadmin@example.com');
select is((select count(*)::int from public.orders), 1, 'Shop admin sees orders');
select is((select count(*)::int from public.submissions), 0, 'Shop admin cannot read Education submissions');
select is((select count(*)::int from public.profiles where role = 'learner'), 0, 'Shop admin cannot read learner profiles');
select throws_ok($$ insert into public.courses (id, title, service_id) values ('shop-c', 'X', 'code-academy') $$,
  '42501', null, 'Shop admin cannot create courses');
select is((select count(*)::int from public.enquiries), 1,
  'PARITY GAP (S1-04): Shop admin can read an Education enquiry');

select pg_temp.login('00000000-0000-0000-0000-000000000004', 'podadmin@example.com');
update public.products set price = 1 where id = 'boots';
select is((select price from public.products where id = 'boots'), 150000::numeric,
  'Podcast admin cannot change shop products');
select is((select count(*)::int from public.orders), 0, 'Podcast admin cannot read orders');

select pg_temp.login('00000000-0000-0000-0000-000000000005', 'eduadmin@example.com');
select is((select count(*)::int from public.orders), 0, 'Education admin cannot read Shop orders');

-- =====================================================================
-- 5. Public visitors
-- =====================================================================
select pg_temp.as_anon();
select lives_ok($$
  insert into public.enquiries (name, email, service_id, message) values ('A', 'a@b.c', 'sportech-shop', 'Hi')
$$, 'visitor can send an enquiry');
select is((select count(*)::int from public.enquiries), 0, 'visitor cannot read enquiries');
select is((select count(*)::int from public.news_articles), 0, 'visitor cannot see draft news');
select is((select count(*)::int from public.products), 2, 'visitor can browse products');

-- =====================================================================
-- 6. Super admin is recognised by verified configured e-mail
-- =====================================================================
select pg_temp.login('00000000-0000-0000-0000-000000000007', 'sportechinnovationsug@gmail.com');
select ok((select private.is_super_admin()), 'configured verified e-mail is super admin');
select is((select count(*)::int from public.admins), 3, 'super admin sees all admin records');

select pg_temp.logout();
select * from finish();
rollback;
