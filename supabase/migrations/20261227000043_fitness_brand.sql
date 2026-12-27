-- =====================================================================
-- Sportech Fitness, piece F1: name, logo and slogan.
--
-- The new service gets its own place in site_branding, beside the other services. Until Fitness has
-- its own administrators (piece F3), only the super admin can change it. Nobody else gains anything.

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
      or (p_key = 'sportech-fitness' and private.is_super_admin());
$$;
