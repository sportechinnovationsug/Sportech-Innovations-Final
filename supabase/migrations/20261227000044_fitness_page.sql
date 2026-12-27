-- =====================================================================
-- Sportech Fitness, piece F2: the texts and picture of the Fitness home page.
--
-- One row 'fitness' in site_content, looked after by the Fitness administrators. Until Fitness opens
-- (piece F17), only they can read it; the other pages stay readable for everyone.

alter table public.site_content drop constraint site_content_page_id_check;
alter table public.site_content add constraint site_content_page_id_check
  check (page_id in ('home', 'about', 'contact', 'innovations', 'podcast', 'shop', 'fitness'));

create or replace function private.can_admin_site_page(p_page text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_page = 'innovations' and private.is_innovations_admin())
      or (p_page in ('home', 'about', 'contact')
          and (private.is_education_admin() or private.is_innovations_admin()))
      or (p_page = 'podcast' and private.is_podcast_admin())
      or (p_page = 'shop' and private.is_shop_admin())
      or (p_page = 'fitness' and private.is_fitness_admin());
$$;

drop policy site_content_select on public.site_content;
create policy site_content_select on public.site_content for select
  using (page_id <> 'fitness' or (select private.is_fitness_admin()));
