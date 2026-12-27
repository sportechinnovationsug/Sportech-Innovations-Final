-- =====================================================================
-- Sportech Fitness, piece F1: a new service with its own administrators, name, logo and slogan.
--
-- Fitness works like the Podcast and the Shop: the super admin gives an administrator the platform
-- 'sportech-fitness'. That person looks after the Fitness logo and the questions about Fitness, and
-- gains nothing in the other services. Nothing here is visible to visitors.

create or replace function private.is_fitness_admin()
returns boolean language sql stable set search_path = ''
as $$ select private.admin_has_platform('sportech-fitness'); $$;

alter table public.site_branding drop constraint site_branding_id_check;
alter table public.site_branding add constraint site_branding_id_check check (id in (
  'global', 'code-academy', 'coach-education', 'athlete-education', 'referees-academy',
  'sportech-innovations', 'sportech-podcast', 'sportech-shop', 'sportech-fitness'));

create or replace function private.can_admin_brand_key(p_key text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_key = 'sportech-innovations' and private.is_innovations_admin())
      or (p_key = 'global' and (private.is_education_admin() or private.is_innovations_admin()))
      or (p_key in ('code-academy', 'coach-education', 'athlete-education', 'referees-academy')
          and private.admin_has_education_service(p_key))
      or (p_key = 'sportech-podcast' and private.is_podcast_admin())
      or (p_key = 'sportech-shop' and private.is_shop_admin())
      or (p_key = 'sportech-fitness' and private.is_fitness_admin());
$$;

create or replace function private.can_admin_enquiry(p_service_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
    or case
         when p_service_id in ('code-academy', 'athlete-education', 'coach-education', 'referees-academy')
           then private.admin_has_education_service(p_service_id)
         when p_service_id in ('sportech-education', 'education')
           then private.is_education_admin()
         when p_service_id in ('sportech-innovations', 'innovations', 'general')
           then private.is_innovations_admin()
         when p_service_id = 'sportech-podcast' then private.is_podcast_admin()
         when p_service_id = 'sportech-shop' then private.is_shop_admin()
         when p_service_id = 'sportech-fitness' then private.is_fitness_admin()
         -- Other services added on the parent site (svc-...): their own admins and
         -- the parent-site admins.
         else private.admin_has_platform(p_service_id) or private.is_innovations_admin()
       end;
$$;
