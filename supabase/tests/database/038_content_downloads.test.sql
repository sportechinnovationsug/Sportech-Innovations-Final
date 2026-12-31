-- Only the super admin, and the Education admins who got the permission, may download course content.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
 ('00000000-0000-4000-8000-0000000003c1', 'learner38@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003c3', 'admin38@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003c4', 'shop38@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003c5', 'educator38@example.com', now(), '{"sportech_signup":{"adult":"yes"}}'),
 ('00000000-0000-4000-8000-0000000003c2', 'sportechinnovationsug@gmail.com', now(), '{"sportech_signup":{"adult":"yes"}}') on conflict do nothing;
insert into public.admins (id, uid, email, admin_tier, status, assigned_platforms, assigned_services) values
 ('00000000-0000-4000-8000-0000000003c3', '00000000-0000-4000-8000-0000000003c3', 'admin38@example.com', 'admin', 'active', '{sportech-education}', '{all}'),
 ('00000000-0000-4000-8000-0000000003c4', '00000000-0000-4000-8000-0000000003c4', 'shop38@example.com', 'admin', 'active', '{sportech-shop}', '{all}');
insert into public.educators (id, uid, email, status, assigned_services) values
 ('00000000-0000-4000-8000-0000000003c5', '00000000-0000-4000-8000-0000000003c5', 'educator38@example.com', 'active', '{code-academy}');
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', case when p is null then '{"role":"anon"}' else '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000003c' || p || '","email":"' || case p when '1' then 'learner38@example.com' when '3' then 'admin38@example.com' when '4' then 'shop38@example.com' when '5' then 'educator38@example.com' else 'sportechinnovationsug@gmail.com' end || '"}' end, true), set_config('role', case when p is null then 'anon' else 'authenticated' end, true); $$;
create function pg_temp.boss() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;

select pg_temp.me(null);
select throws_ok($$ select public.can_download_course_content() $$, '42501', null, 'a visitor cannot even ask');
select pg_temp.me('1');
select is(public.can_download_course_content(), false, 'a learner may not');
select pg_temp.me('5');
select is(public.can_download_course_content(), false, 'an educator may not');
select pg_temp.me('3');
select is(public.can_download_course_content(), false, 'an admin may not by default');
select throws_ok($$ update public.admins set can_download_content = true where id = '00000000-0000-4000-8000-0000000003c3' $$, '42501', null, 'an admin cannot give it to himself');
select is(public.can_download_course_content(), false, 'and still may not');
select pg_temp.me('2');
select is(public.can_download_course_content(), true, 'the super admin may');
update public.admins set can_download_content = true where id in ('00000000-0000-4000-8000-0000000003c3', '00000000-0000-4000-8000-0000000003c4');
select pg_temp.me('3');
select is(public.can_download_course_content(), true, 'the super admin gave it to the admin');
select pg_temp.me('4');
select is(public.can_download_course_content(), false, 'an admin of the Shop only has nothing to download here');
select pg_temp.boss();
update public.admins set status = 'suspended' where id = '00000000-0000-4000-8000-0000000003c3';
select pg_temp.me('3');
select is(public.can_download_course_content(), false, 'a suspended admin may not');
select pg_temp.boss();
update public.admins set status = 'active', can_download_content = false where id = '00000000-0000-4000-8000-0000000003c3';
select pg_temp.me('3');
select is(public.can_download_course_content(), false, 'taken back');
select is((select count(*)::int from public.admins), 1, 'an admin sees only the own row');
select * from finish();
rollback;
