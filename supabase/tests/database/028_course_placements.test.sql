-- A course in more than one category.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into public.courses (id, title, service_id, publication_status, category) values ('co-old', 'Old', 'code-academy', 'published', 'Science');
select is((select placements from public.courses where id = 'co-old'), null, 'older courses need no list');
select lives_ok($$ update public.courses set placements = '[{"category":"Science","subcategories":[{"id":"level-all","name":"All Education Levels"}]},{"category":"Mathematics","subcategories":[]}]' where id = 'co-old' $$, 'two categories');
select throws_ok($$ update public.courses set placements = '{"category":"Science"}' where id = 'co-old' $$, '23514', null, 'it must be a list');
select throws_ok($$ update public.courses set placements = (select jsonb_agg(jsonb_build_object('category', n)) from generate_series(1, 9) n) where id = 'co-old' $$, '23514', null, 'at most eight');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select is((select jsonb_array_length(placements) from public.courses where id = 'co-old'), 2, 'a visitor reads them');
with u as (update public.courses set placements = null where id = 'co-old' returning 1) select is((select count(*)::int from u), 0, 'but changes none');
select * from finish();
rollback;
