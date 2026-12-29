-- A course category for one, some or all academies.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into public.categories (id, name, service_id) values ('cat-old', 'Old', 'all');
select is((select service_ids from public.categories where id = 'cat-old'), null, 'old categories need no list');
select lives_ok($$ insert into public.categories (id, name, service_id, service_ids) values ('cat-three', 'Three', 'all', '{code-academy,coach-education,referees-academy}') $$, 'three academies');
select lives_ok($$ update public.categories set service_ids = '{}' where id = 'cat-three' $$, 'an empty list is allowed');
select throws_ok($$ update public.categories set service_ids = '{nowhere}' where id = 'cat-three' $$, '23514', null, 'an unknown academy is refused');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select isnt((select count(*)::int from public.categories), 0, 'a visitor reads categories');
select throws_ok($$ insert into public.categories (id, name) values ('cat-x', 'X') $$, '42501', null, 'but writes none');
select * from finish();
rollback;
