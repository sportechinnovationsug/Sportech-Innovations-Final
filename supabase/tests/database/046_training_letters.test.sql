-- The introductory letter for industrial training: only the learner of the module gets it, anyone can check it, an administrator can cancel it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
insert into public.courses (id, title, slug, service_id, publication_status, is_free, price_ugx, modules) values
 ('c-tl', 'ICT', 'ict-tl', 'code-academy', 'published', true, 0, '[{"id":"one","title":"One","year":"Year 1","semester":"Semester 1"},{"id":"two","title":"Training","code":"T1","marking":"training","year":"Year 1","semester":"Semester 2"}]');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000004c1', 'learner46@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000004c3', 'other46@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000004c4', 'noage46@example.com', now(), '{}'),
 ('00000000-0000-4000-8000-0000000004c2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.profiles (id, app_uid, email, display_name, role, status)
 select id, id::text, email, 'Auma Grace', 'learner', 'active' from auth.users where id::text like '00000000-0000-4000-8000-0000000004c%'
 on conflict (id) do update set display_name = excluded.display_name;
insert into public.enrolments (id, user_id, course_id, course_title, service_id, status)
 select u || '_c-tl', u, 'c-tl', 'ICT', 'code-academy', 'active' from unnest(array['00000000-0000-4000-8000-0000000004c1', '00000000-0000-4000-8000-0000000004c4']) u;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000004c' || p || '","email":"' || case p when '2' then 'sportechinnovationsug@gmail.com' else 'x46@example.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.ask(p_place text, p_day date default current_date + 7, p_module text default 'two') returns jsonb language sql as $$ select public.make_training_letter('c-tl', p_module, p_place, 'Kasese', p_day) $$;

select pg_temp.me('3');
select throws_like($$ select pg_temp.ask('Computer Centre') $$, '%when the module is yours%', 'nobody gets a letter without the module');
select pg_temp.me('4');
select throws_like($$ select pg_temp.ask('Computer Centre') $$, '%confirm your age%', 'the age comes first');
select pg_temp.me('1');
select throws_like($$ select pg_temp.ask('Computer Centre', current_date + 7, 'one') $$, '%no industrial training%', 'only for a training');
select throws_like($$ select pg_temp.ask('x') $$, '%name of the workplace%', 'a workplace needs a name');
select throws_like($$ select pg_temp.ask('Computer Centre', current_date - 2) $$, '%first day%', 'not in the past');
select is(pg_temp.ask(E' Computer \n Centre ') ->> 'workplace', 'Computer Centre', 'the learner gets the letter, with a clean name');
select is(pg_temp.ask('computer centre') ->> 'id', public.my_training_letters('c-tl', 'two') -> 0 ->> 'id', 'the same place and day give the same letter');
select cmp_ok(extract(isodow from (public.my_training_letters('c-tl', 'two') -> 0 ->> 'until')::date)::int, '<', 6, 'the last day is a working day');
select throws_ok($$ select * from private.training_letters $$, '42501', null, 'nobody reads the table itself');
select is(public.training_letters_list(), '[]'::jsonb, 'a learner does not see the letters of others');
select throws_like($$ select public.set_training_letter_status(public.my_training_letters('c-tl', 'two') -> 0 ->> 'id', false, 'reason') $$, '%Only an administrator%', 'nor cancels one');
select pg_temp.ask('Place ' || n) from generate_series(1, 9) n;
select throws_like($$ select pg_temp.ask('Place 10') $$, '%10 letters%', 'ten letters for one training');
select pg_temp.me('2');
select is(jsonb_array_length(public.training_letters_list()), 10, 'the administrator sees all');
select throws_like($$ select public.set_training_letter_status('SPT-NO', false, 'reason') $$, '%Only an administrator%', 'a number that is not there changes nothing');
select is(public.set_training_letter_status(public.training_letters_list() -> 0 ->> 'id', false, 'Wrong day') ->> 'status', 'revoked', 'and cancels one');
select pg_temp.boss();
create temp table one as select id from private.training_letters where status = 'revoked';
grant select on one to anon;
select pg_temp.me(null);
select is(public.check_document((select id from one)) ->> 'status', 'revoked', 'anyone sees that it is cancelled');
select ok(not public.check_document((select id from one)) ?| array['workplace', 'town'], 'but not where the learner will be');
select throws_ok($$ select pg_temp.ask('Computer Centre') $$, '42501', null, 'a visitor gets no letter');
select * from finish();
rollback;
