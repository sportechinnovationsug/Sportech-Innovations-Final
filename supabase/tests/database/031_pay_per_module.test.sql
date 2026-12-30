-- Paying for a module opens the whole module and nothing else.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx) values ('c-pay', 'ICT', 'ict-pay', 'code-academy', 'published', false, 100000);
insert into public.lessons (course_id, id, title, year, semester, sort_order, publication_status, module_id, content) values
 ('c-pay', 'a', 'A', 'Year 1', 'Semester 1', 1, 'published', 'm1', 'text a'), ('c-pay', 'b', 'B', 'Year 1', 'Semester 1', 2, 'published', 'm1', 'text b'),
 ('c-pay', 'c', 'C', 'Year 1', 'Semester 1', 3, 'published', 'm2', 'text c'), ('c-pay', 'd', 'D', 'Year 1', 'Semester 1', 4, 'published', null, 'text d'), ('c-pay', 'e', 'E', 'Year 1', 'Semester 1', 5, 'published', null, 'text e');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000003b1', 'learner31@example.com', now()), ('00000000-0000-4000-8000-0000000003b2', 'other31@example.com', now());
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status, access_scope, paid_unit_ids)
values ('00000000-0000-4000-8000-0000000003b1_c-pay', '00000000-0000-4000-8000-0000000003b1', 'c-pay', 'ICT', 'code-academy', 'active', 'partial_units', '["a","d"]');
create function pg_temp.txt(p text) returns text language sql as $$ select content from public.get_course_lessons('c-pay') where id = p $$;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003b1","email":"learner31@example.com"}', true), set_config('role', 'authenticated', true);
select is(pg_temp.txt('a'), 'text a', 'the paid sub-module is open');
select is(pg_temp.txt('b'), 'text b', 'and so is the rest of its module');
select is(pg_temp.txt('c'), '', 'another module is closed');
select is(pg_temp.txt('d'), 'text d', 'a paid part without a module is open');
select is(pg_temp.txt('e'), '', 'but it opens no other part without a module');
reset role;
update public.enrolments set status = 'cancelled' where course_id = 'c-pay';
select set_config('role', 'authenticated', true);
select is(pg_temp.txt('a'), '', 'a cancelled enrolment opens nothing');
select is(pg_temp.txt('b'), '', 'in the whole module');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003b2","email":"other31@example.com"}', true);
select is(pg_temp.txt('b'), '', 'another learner sees nothing');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select is(pg_temp.txt('b'), '', 'a visitor sees nothing');
reset role;
select * from finish();
rollback;
