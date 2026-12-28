-- Sportech Fitness, piece F2: who may read and change the Fitness home page.
begin;
create extension if not exists pgtap with schema extensions;
-- As if Fitness were closed (this test changes nothing for good). The opening is tested in 026.
create or replace function private.can_see_fitness() returns boolean language sql stable set search_path = '' as $$ select private.is_fitness_admin() $$;
select plan(24);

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
create or replace function pg_temp.save(p_page text) returns void language sql as $$
  insert into public.site_content (page_id, data) values (p_page, '{"headline":"First"}')
  on conflict (page_id) do update set data = '{"headline":"Changed"}' $$;

delete from public.site_content;
insert into public.site_content (page_id, data) select p, '{}' from unnest(array['home','about','contact','innovations','podcast','shop']) p;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  select ('00000000-0000-0000-0000-0000000009' || n)::uuid, e, now(), '{"sportech_signup":{"adult":"yes"}}'::jsonb
    from (values ('01', 'learner9@example.com'), ('02', 'shop9@example.com'), ('03', 'podcast9@example.com'), ('04', 'education9@example.com'), ('05', 'innovations9@example.com'), ('07', 'fitness9@example.com')) v(n, e);
insert into auth.users (id, email, email_confirmed_at) select '00000000-0000-0000-0000-000000000906', 'sportechinnovationsug@gmail.com', now()
  where not exists (select 1 from auth.users where email = 'sportechinnovationsug@gmail.com');
insert into public.profiles (id, app_uid, email, role, display_name)
  select id, id::text, email, 'learner', 'T' from auth.users where email like '%9@example.com' on conflict do nothing;
insert into public.admins (id, email, admin_tier, status, assigned_platforms)
  select id::text, email, 'admin', 'active', array['sportech-' || split_part(email, '9', 1)] from auth.users
   where email in ('shop9@example.com', 'podcast9@example.com', 'education9@example.com', 'innovations9@example.com', 'fitness9@example.com');


select pg_temp.login('fitness9@example.com');
select lives_ok($$ select pg_temp.save('fitness') $$, 'a Fitness administrator adds the page');
select lives_ok($$ select pg_temp.save('fitness') $$, 'and changes it');
select is((select data ->> 'headline' from public.site_content where page_id = 'fitness'), 'Changed', 'and reads it');
select throws_ok($$ select pg_temp.save('shop') $$, '42501', null, 'but does not change the Shop page');
select throws_ok($$ select pg_temp.save('podcast') $$, '42501', null, 'nor the Podcast page');
select throws_ok($$ select pg_temp.save('innovations') $$, '42501', null, 'nor the start page');

select pg_temp.logout();
select set_config('role', 'anon', true);
select is((select count(*)::int from public.site_content), 6, 'a visitor reads the six open pages');
select is((select count(*)::int from public.site_content where page_id = 'fitness'), 0, 'but not the Fitness page');
select throws_ok($$ insert into public.site_content (page_id) values ('fitness') $$, '42501', null, 'and cannot write');

select pg_temp.login('learner9@example.com');
select is((select count(*)::int from public.site_content), 6, 'a learner reads the six open pages, not Fitness');
select throws_ok($$ select pg_temp.save('fitness') $$, '42501', null, 'and cannot change it');
update public.site_content set data = '{"headline":"Hacked"}' where page_id = 'fitness';
delete from public.site_content where page_id = 'fitness';
select pg_temp.login('shop9@example.com');
select is((select count(*)::int from public.site_content where page_id = 'fitness'), 0, 'the Shop administrator does not see the Fitness page');
select throws_ok($$ select pg_temp.save('fitness') $$, '42501', null, 'nor change it');
select lives_ok($$ select pg_temp.save('shop') $$, 'but still changes the own page');
select pg_temp.login('podcast9@example.com');
select is((select count(*)::int from public.site_content where page_id = 'fitness'), 0, 'the Podcast administrator does not see the Fitness page');
select throws_ok($$ select pg_temp.save('fitness') $$, '42501', null, 'nor change it');
select lives_ok($$ select pg_temp.save('podcast') $$, 'but still changes the own page');
select pg_temp.login('innovations9@example.com');
select is((select count(*)::int from public.site_content where page_id = 'fitness'), 0, 'the Innovations administrator does not see the Fitness page');
select throws_ok($$ select pg_temp.save('fitness') $$, '42501', null, 'nor change it');
select lives_ok($$ select pg_temp.save('innovations') $$, 'but still changes the own page');

select pg_temp.login('sportechinnovationsug@gmail.com');
select is((select data ->> 'headline' from public.site_content where page_id = 'fitness'), 'Changed', 'nobody else changed or deleted it');
select lives_ok($$ delete from public.site_content where page_id = 'fitness' $$, 'the owner deletes it');
select is((select count(*)::int from public.site_content), 6, 'the six other pages are still there');
select pg_temp.logout();
select throws_ok($$ insert into public.site_content (page_id) values ('something-else') $$, '23514', null, 'no other names are accepted');

select * from finish();
rollback;
