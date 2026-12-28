-- Sportech Fitness, piece F7: the list of programmes.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(11);

create or replace function pg_temp.login(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', (select json_build_object('sub', id, 'email', email, 'role', 'authenticated')::text from auth.users where email = p_email), true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create or replace function pg_temp.item(p_ex text, p_more jsonb default '{}') returns jsonb language sql volatile as $$
  select jsonb_build_object('id', gen_random_uuid(), 'exercise', p_ex, 'sets', 3, 'kind', 'reps', 'amount', 10, 'pause', 60) || p_more $$;
create or replace function pg_temp.day(p_items jsonb, p_rest boolean default false) returns jsonb language sql volatile as $$
  select jsonb_build_object('id', gen_random_uuid(), 'title', '', 'rest', p_rest, 'items', p_items) $$;
create or replace function pg_temp.week(variadic p_days jsonb[]) returns jsonb language sql volatile as $$
  select jsonb_build_object('id', gen_random_uuid(), 'days', to_jsonb(p_days)) $$;
create or replace function pg_temp.one(p_ex text, p_more jsonb default '{}') returns jsonb language sql volatile as $$
  select jsonb_build_array(pg_temp.week(pg_temp.day(jsonb_build_array(pg_temp.item(p_ex, p_more))))) $$;
create or replace function pg_temp.set_plan(p_plan jsonb) returns void language sql volatile as $$
  update public.fitness_programmes set plan = p_plan $$;
create or replace function pg_temp.add(p_name text, p_plan jsonb, p_shown boolean default false) returns void language sql as $$
  insert into public.fitness_programmes (name, summary, level, goal, audience, plan, is_shown) values (p_name, 'Text', 'beginner', 'general', 'everyone', p_plan, p_shown) $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  select ('00000000-0000-0000-0000-0000000009' || n)::uuid, e, now(), '{"sportech_signup":{"adult":"yes"}}'::jsonb
    from (values ('01', 'learner9@example.com'), ('02', 'shop9@example.com'), ('03', 'podcast9@example.com'), ('04', 'education9@example.com'), ('05', 'innovations9@example.com'), ('07', 'fitness9@example.com'), ('08', 'trainer9@example.com')) v(n, e);
insert into auth.users (id, email, email_confirmed_at) select '00000000-0000-0000-0000-000000000906', 'sportechinnovationsug@gmail.com', now()
  where not exists (select 1 from auth.users where email = 'sportechinnovationsug@gmail.com');
insert into public.profiles (id, app_uid, email, role, display_name)
  select id, id::text, email, 'learner', 'T' from auth.users where email like '%9@example.com' on conflict do nothing;
insert into public.admins (id, email, admin_tier, status, assigned_platforms)
  select id::text, email, 'admin', 'active', array['sportech-' || split_part(email, '9', 1)] from auth.users
   where email in ('shop9@example.com', 'podcast9@example.com', 'education9@example.com', 'innovations9@example.com', 'fitness9@example.com');


insert into public.admins (id, email, display_name, admin_tier, status, assigned_platforms)
  select id::text, email, 'Trainer Tom', 'admin', 'active', array['sportech-fitness'] from auth.users where email = 'trainer9@example.com';
insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Squat', 'beginner', 'legs', 'none', 'dQw4w9WgXcQ', '{Down}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Draft', 'beginner', 'legs', 'none', null, '{}', '{}', false);

create or replace function pg_temp.uid(p_email text) returns text language sql stable security definer as $$ select id::text from auth.users where email = p_email $$;
create or replace function pg_temp.st() returns text language sql stable as $$ select status || case when is_shown then ' shown' else '' end from public.fitness_programmes $$;
create or replace function pg_temp.send() returns void language sql volatile as $$ select public.fitness_send_for_check(id) from public.fitness_programmes $$;
create or replace function pg_temp.decide(p_ok boolean, p_note text default null) returns void language sql volatile as $$
  select public.fitness_check_programme(id, p_ok, p_note, updated_at) from public.fitness_programmes $$;
-- now() stands still inside one transaction, so the test moves "updated_at" itself where it matters.

create or replace function pg_temp.names() returns text language sql stable as $$ select string_agg(name, ',' order by name) from public.fitness_programme_list() $$;
create or replace function pg_temp.publish() returns void language plpgsql as $$
declare p record;
begin
  for p in select id from public.fitness_programmes where status = 'draft' loop
    perform public.fitness_send_for_check(p.id);
    perform public.fitness_check_programme(p.id, true, null, (select updated_at from public.fitness_programmes where id = p.id));
    update public.fitness_programmes set is_shown = true where id = p.id;
  end loop;
end $$;
insert into public.fitness_exercises (id, name, level, body_part, equipment, youtube_id, steps, safety_tips, is_shown) values
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Rope', 'beginner', 'legs', 'simple', 'aaaaaaaaaaa', '{Jump}', '{Stop}', true),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'Sprint', 'beginner', 'legs', 'field', 'bbbbbbbbbbb', '{Run}', '{Stop}', true);

select pg_temp.login('fitness9@example.com');
select pg_temp.add('Easy', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001') || jsonb_build_array(pg_temp.week(pg_temp.day('[]', true), pg_temp.day(jsonb_build_array(pg_temp.item('aaaaaaaa-0000-4000-8000-000000000003'))))));
select pg_temp.login('sportechinnovationsug@gmail.com');
select is((select count(*)::int from public.fitness_programme_list()), 0, 'a programme that is not approved is not listed');
select pg_temp.publish();
select is(pg_temp.names(), 'Easy', 'an approved and shown one is');
select is((select (weeks, training_days, equipment, youtube_id)::text from public.fitness_programme_list()), '(2,2,simple,dQw4w9WgXcQ)', 'weeks, training days, equipment and the picture of the first exercise are right');
select pg_temp.login('fitness9@example.com');
select pg_temp.add('Field', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000004'));
select pg_temp.login('sportechinnovationsug@gmail.com');
select pg_temp.publish();
select is((select equipment from public.fitness_programme_list() where name = 'Field'), 'field', 'a sports field is recognised');
update public.fitness_programmes set picture = 'data:image/png;base64,AA' where name = 'Field';
select is(pg_temp.names(), 'Easy', 'a changed programme leaves the list');
select pg_temp.publish();
select is((select picture || coalesce(youtube_id, ' own only') from public.fitness_programme_list() where name = 'Field'), 'data:image/png;base64,AA own only', 'an own picture is used first');
update public.fitness_programmes set is_shown = false where name = 'Easy';
select is(pg_temp.names(), 'Field', 'a hidden programme leaves the list');
select pg_temp.login('fitness9@example.com');
select is(pg_temp.names(), 'Field', 'a Fitness administrator sees the list');
select pg_temp.login('learner9@example.com');
select is((select count(*)::int from public.fitness_programme_list()), 0, 'until Fitness opens, a learner sees nothing');
select pg_temp.login('shop9@example.com');
select is((select count(*)::int from public.fitness_programme_list()), 0, 'nor another administrator');
select pg_temp.logout();
select set_config('role', 'anon', true);
select is((select count(*)::int from public.fitness_programme_list()), 0, 'nor a visitor');

select * from finish();
rollback;
