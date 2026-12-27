-- Sportech Fitness, piece F6: checking programmes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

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

select pg_temp.login('fitness9@example.com');
select throws_ok($$ insert into public.fitness_checkers (id, training) values (private.app_uid(), 'Myself') $$, '42501', null, 'an administrator cannot make himself a checker');
select is(public.am_i_fitness_checker(), false, 'and is not one');
select lives_ok($$ select pg_temp.add('Start', pg_temp.one('aaaaaaaa-0000-4000-8000-000000000001'), true) $$, 'a new programme is saved');
select is(pg_temp.st(), 'draft', 'not checked and hidden, whatever was asked');
select throws_ok($$ update public.fitness_programmes set status = 'approved' $$, '42501', null, 'the step cannot be written directly');
select throws_ok($$ update public.fitness_programmes set checked_by = 'me' $$, '42501', null, 'nor who checked it');
select throws_ok($$ insert into public.fitness_programmes (name, level, goal, audience, status) values ('B', 'beginner', 'general', 'everyone', 'approved') $$, '42501', null, 'nor with a new one');
select throws_ok($$ update public.fitness_programmes set is_shown = true $$, '23514', null, 'it cannot be shown without approval');
select lives_ok($$ select pg_temp.send() $$, 'it is sent for checking');
select throws_ok($$ select pg_temp.send() $$, '55000', null, 'only once');
select throws_ok($$ select pg_temp.decide(true) $$, '42501', null, 'an administrator who is not a checker cannot approve');

select pg_temp.login('trainer9@example.com');
select throws_ok($$ select pg_temp.decide(true) $$, '42501', null, 'nor a trainer before the owner approved the trainer');
select pg_temp.login('sportechinnovationsug@gmail.com');
select lives_ok($$ insert into public.fitness_checkers (id, training) values (pg_temp.uid('trainer9@example.com'), 'CAF C licence') $$, 'the owner chooses the trainer');
select throws_ok($$ insert into public.fitness_checkers (id, training) values (pg_temp.uid('fitness9@example.com'), ' ') $$, '23514', null, 'the training must be written down');
select pg_temp.login('trainer9@example.com');
select is(public.am_i_fitness_checker(), true, 'now the trainer is a checker');
select throws_ok($$ select pg_temp.decide(false, ' ') $$, '22023', null, 'sending back needs a note');
select lives_ok($$ select pg_temp.decide(false, 'Shorter rest, please') $$, 'the trainer sends it back');
select is((select status || ': ' || check_note || ' / ' || checked_by_name from public.fitness_programmes), 'returned: Shorter rest, please / Trainer Tom', 'with note and name');

select pg_temp.login('fitness9@example.com');
update public.fitness_programmes set summary = 'Better text';
select pg_temp.send();
select pg_temp.login('trainer9@example.com');
select throws_ok($$ select public.fitness_check_programme(id, true, null, updated_at - interval '1 second') from public.fitness_programmes $$, '55000', null, 'an older version cannot be approved');
select lives_ok($$ select pg_temp.decide(true) $$, 'the trainer approves it');
select lives_ok($$ update public.fitness_programmes set is_shown = true $$, 'now it can be shown');
select throws_ok($$ update public.fitness_exercises set is_shown = false $$, '55006', null, 'its exercise cannot be hidden');
select lives_ok($$ update public.fitness_programmes set is_shown = false $$, 'hiding it');
select is(pg_temp.st(), 'approved', 'keeps the approval');
update public.fitness_programmes set is_shown = true;
select lives_ok($$ update public.fitness_programmes set summary = 'Changed by the trainer' $$, 'any change');
select is(pg_temp.st(), 'draft', 'takes the approval away and hides it');
select pg_temp.send();
select throws_ok($$ select pg_temp.decide(true) $$, '42501', null, 'the trainer cannot approve an own change');
select pg_temp.login('sportechinnovationsug@gmail.com');
select lives_ok($$ select pg_temp.decide(true) $$, 'the owner can');
update public.fitness_programmes set is_shown = true;
select lives_ok($$ update public.fitness_exercises set steps = '{Down,Up}' $$, 'a changed exercise');
select is(pg_temp.st(), 'waiting', 'must be checked again in its programmes');
select ok((select check_note like '%Squat%' from public.fitness_programmes), 'with the reason');
select lives_ok($$ delete from public.fitness_checkers $$, 'the owner takes the right away');
select pg_temp.login('trainer9@example.com');
select throws_ok($$ select pg_temp.decide(false, 'No longer') $$, '42501', null, 'the trainer can no longer decide');

select pg_temp.logout();
insert into public.fitness_checkers (id, training) values (pg_temp.uid('shop9@example.com'), 'Wrong service');
select pg_temp.login('shop9@example.com');
select is(public.am_i_fitness_checker(), false, 'a checker must also be a Fitness administrator');
select throws_ok($$ select public.fitness_send_for_check(gen_random_uuid()) $$, '42501', null, 'others cannot send');
select pg_temp.logout();
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.fitness_checkers $$, '42501', null, 'visitors do not see the checkers');
select throws_ok($$ select public.fitness_check_programme(gen_random_uuid(), true, null, now()) $$, '42501', null, 'and cannot use the checking');

select * from finish();
rollback;
