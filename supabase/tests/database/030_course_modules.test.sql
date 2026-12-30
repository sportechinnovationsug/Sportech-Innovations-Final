-- Course > module > sub-module, with one year and semester for a whole module.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
insert into public.courses (id, title, slug, service_id, publication_status) values ('c-mod', 'ICT', 'ict', 'code-academy', 'published');
insert into public.lessons (course_id, id, title, year, semester, sort_order, publication_status) values
 ('c-mod', 'a', 'Computer basics', 'Year 1', 'Semester 1', 1, 'published'), ('c-mod', 'b', 'Networks', 'Year 1', 'Semester 1', 2, 'published'), ('c-mod', 'c', 'Loose', 'Year 1', 'Semester 1', 3, 'draft');
create function pg_temp.u(p text) returns text language sql as $$ select concat_ws('/', coalesce(module_id, '-'), year, semester, sort_order) from public.lessons where course_id = 'c-mod' and id = p $$;
create function pg_temp.save(m text, u text) returns void language sql as $$ select public.save_course_structure('c-mod', m::jsonb, u::jsonb) $$;

select lives_ok($$ select pg_temp.save('[{"id":"m1","title":"Literacy","year":"Year 1","semester":"Semester 1","code":"N1"},{"id":"m2","title":"Networking","year":"Year 1","semester":"Semester 2"}]', '[{"id":"b","moduleId":"m2"},{"id":"a","moduleId":"m1"},{"id":"c","moduleId":null}]') $$, 'modules are saved');
select is((select modules -> 1 ->> 'title' from public.courses where id = 'c-mod'), 'Networking', 'in their order');
select is(pg_temp.u('b'), 'm2/Year 1/Semester 2/1', 'a sub-module gets the year and semester of its module');
select is(pg_temp.u('a'), 'm1/Year 1/Semester 1/2', 'and its place');
select is(pg_temp.u('c'), '-/Year 1/Semester 1/3', 'a unit without a module keeps its own');
select pg_temp.save('[{"id":"m1","title":"Literacy","year":"Year 2","semester":"Semester 1"}]', '[{"id":"a","moduleId":"m1"},{"id":"b","moduleId":"m2"},{"id":"c"}]');
select is(pg_temp.u('a'), 'm1/Year 2/Semester 1/1', 'a moved module takes its sub-modules along');
select is(pg_temp.u('b'), '-/Year 1/Semester 2/2', 'a deleted module leaves its sub-modules');
select pg_temp.save('[{"id":"m1","title":"Literacy","year":"Year 3","semester":"Semester 2"}]', '[]');
select is(pg_temp.u('a'), 'm1/Year 3/Semester 2/1', 'a sub-module follows its module even when it was not in the list');
select pg_temp.save('[]', '[]');
select is(pg_temp.u('a'), '-/Year 3/Semester 2/1', 'also when the list of units was empty');
select throws_ok($$ select pg_temp.save('[{"id":"m1","title":" ","year":"Year 1","semester":"Semester 1"}]', '[]') $$, '22023', null, 'a module needs a name');
select throws_ok($$ select pg_temp.save('[{"id":"m1","title":"A","year":"Year 1","semester":"S"},{"id":"m1","title":"B","year":"Year 1","semester":"S"}]', '[]') $$, '22023', null, 'and an id of its own');
select throws_ok($$ update public.courses set modules = '{"a":1}' where id = 'c-mod' $$, '23514', null, 'other shapes are refused');
select throws_ok($$ select public.save_course_structure('nothing', '[]', '[]') $$, '42501', null, 'an unknown course is refused');
select pg_temp.save('[{"id":"m1","title":"Literacy","year":"Year 1","semester":"Semester 1"}]', '[{"id":"a","moduleId":"m1"}]');

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000003a1', 'learner30@example.com', now());
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003a1","email":"learner30@example.com"}', true), set_config('role', 'authenticated', true);
select throws_ok($$ select public.save_course_structure('c-mod', '[]', '[]') $$, '42501', null, 'a learner changes nothing');
select is((select module_id from public.get_course_lessons('c-mod') where id = 'a'), 'm1', 'but sees the module of a unit');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select throws_ok($$ select public.save_course_structure('c-mod', '[]', '[]') $$, '42501', null, 'a visitor cannot call it');
select is((select jsonb_array_length(modules) from public.courses where id = 'c-mod'), 1, 'but sees the modules');
reset role;
select lives_ok($$ select pg_temp.save('[{"id":"m1","title":"Project","year":"Year 1","semester":"Semester 1","direct":true}]', '[{"id":"a","moduleId":"m1"}]') $$, 'a module can hold its topics directly');
select * from finish();
rollback;
