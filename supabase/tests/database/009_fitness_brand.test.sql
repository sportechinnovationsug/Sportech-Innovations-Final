-- Sportech Fitness, piece F1: who may change the Fitness logo and slogan, and read the Fitness enquiries.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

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
create or replace function pg_temp.save(p_key text) returns void language sql as $$
  insert into public.site_branding (id, logo_url, main_title, service_text, slogan) values (p_key, '/x.svg', 'SPORTECH', 'TEST', 'Test')
  on conflict (id) do update set slogan = 'Changed' $$;

delete from public.site_branding;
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

select pg_temp.login('learner9@example.com');
select throws_ok($$ select pg_temp.save('sportech-fitness') $$, '42501', null, 'a learner cannot');
select pg_temp.login('shop9@example.com');
select throws_ok($$ select pg_temp.save('sportech-fitness') $$, '42501', null, 'a Shop administrator cannot');
select lives_ok($$ select pg_temp.save('sportech-shop') $$, 'but still changes the Shop logo');
select throws_ok($$ select pg_temp.save('sportech-podcast') $$, '42501', null, 'and not the Podcast logo');
select pg_temp.login('podcast9@example.com');
select throws_ok($$ select pg_temp.save('sportech-fitness') $$, '42501', null, 'a Podcast administrator cannot');
select lives_ok($$ select pg_temp.save('sportech-podcast') $$, 'but still changes the Podcast logo');
select pg_temp.login('education9@example.com');
select throws_ok($$ select pg_temp.save('sportech-fitness') $$, '42501', null, 'an Education administrator cannot');
select lives_ok($$ select pg_temp.save('global') $$, 'but still changes the general logo');
select pg_temp.login('innovations9@example.com');
select throws_ok($$ select pg_temp.save('sportech-fitness') $$, '42501', null, 'an Innovations administrator cannot');
select lives_ok($$ select pg_temp.save('sportech-innovations') $$, 'but still changes the Innovations logo');
select pg_temp.login('fitness9@example.com');
select lives_ok($$ select pg_temp.save('sportech-fitness') $$, 'a Fitness administrator adds the Fitness logo');
select lives_ok($$ select pg_temp.save('sportech-fitness') $$, 'and changes it');
select throws_ok($$ select pg_temp.save('sportech-shop') $$, '42501', null, 'but not the Shop logo');
select throws_ok($$ select pg_temp.save('sportech-podcast') $$, '42501', null, 'not the Podcast logo');
select throws_ok($$ select pg_temp.save('global') $$, '42501', null, 'and not the general logo');
select is((select array_agg(k order by k) from unnest(array['sportech-fitness','sportech-shop','sportech-podcast','code-academy','general','sportech-education']) k
  where private.can_admin_enquiry(k)), array['sportech-fitness'], 'reads the Fitness enquiries only');
select is((select private.is_shop_admin() or private.is_podcast_admin() or private.is_education_admin() or private.is_innovations_admin()), false, 'has no other service');
delete from public.site_branding where id = 'sportech-fitness';
select pg_temp.login('shop9@example.com');
select is(private.can_admin_enquiry('sportech-fitness'), false, 'a Shop administrator does not read Fitness enquiries');
select is(private.can_admin_enquiry('sportech-shop'), true, 'but still reads the Shop ones');
select pg_temp.login('education9@example.com');
select is(private.can_admin_enquiry('sportech-fitness'), false, 'an Education administrator does not read Fitness enquiries');
select pg_temp.login('innovations9@example.com');
select is(private.can_admin_enquiry('sportech-fitness'), false, 'an Innovations administrator does not read Fitness enquiries');
select pg_temp.login('sportechinnovationsug@gmail.com');
select lives_ok($$ select pg_temp.save('sportech-fitness') $$, 'the owner can add the Fitness logo');
select lives_ok($$ select pg_temp.save('sportech-fitness') $$, 'and change it');
select is((select slogan from public.site_branding where id = 'sportech-fitness'), 'Changed', 'the change is saved');
select lives_ok($$ delete from public.site_branding where id = 'sportech-fitness' $$, 'and go back to the standard logo');
select pg_temp.logout();
select throws_ok($$ select pg_temp.save('something-else') $$, '23514', null, 'no other names are accepted');

select * from finish();
rollback;
