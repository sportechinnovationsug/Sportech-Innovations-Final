-- Task 7.2: admins are limited to their own service.
-- Closes PARITY GAPS S1-04, S1-05 and S1-06.
--
-- S1-06  An admin with no assigned platform no longer counts as an Education admin:
--        no platform means no admin rights (the super admin is unaffected).
-- S1-04  Enquiries are visible only to the admins of the service they were sent to.
--        Error reports (technical data with users' emails) are visible only to the
--        super admin.
-- S1-05  Education admins no longer edit the parent site: the "innovations" page and
--        the "sportech-innovations" brand belong to Innovations admins only.
--        Education's own pages (home, about, contact), the "global" Education brand,
--        and the partner logos, sport logos and newsroom (shown on both the Education
--        and the parent home pages) stay shared, as decided in task 7.2.

-- ---------------------------------------------------------------------
-- S1-06: no assigned platform = no platform.
-- ---------------------------------------------------------------------
create or replace function private.admin_has_platform(p_platform text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin() or (
    private.is_active_admin() and exists (
      select 1 from public.admins a
      where a.id = private.app_uid()
        and a.assigned_platforms is not null
        and ('all' = any (a.assigned_platforms) or p_platform = any (a.assigned_platforms))
    )
  );
$$;

-- ---------------------------------------------------------------------
-- S1-04: enquiries by service; error reports for the super admin.
-- ---------------------------------------------------------------------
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
         -- Other services added on the parent site (svc-...): their own admins and
         -- the parent-site admins.
         else private.admin_has_platform(p_service_id) or private.is_innovations_admin()
       end;
$$;

grant execute on function private.can_admin_enquiry(text) to anon, authenticated;

drop policy if exists enquiries_select on public.enquiries;
create policy enquiries_select on public.enquiries for select
  using (private.can_admin_enquiry(service_id));

drop policy if exists enquiries_update on public.enquiries;
create policy enquiries_update on public.enquiries for update
  using (private.can_admin_enquiry(service_id))
  with check (private.can_admin_enquiry(service_id));

drop policy if exists enquiries_delete on public.enquiries;
create policy enquiries_delete on public.enquiries for delete
  using (private.can_admin_enquiry(service_id));

drop policy if exists error_reports_select on public.error_reports;
create policy error_reports_select on public.error_reports for select
  using ((select private.is_super_admin()));

drop policy if exists error_reports_update on public.error_reports;
create policy error_reports_update on public.error_reports for update
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists error_reports_delete on public.error_reports;
create policy error_reports_delete on public.error_reports for delete
  using ((select private.is_super_admin()));

-- Anyone may still file a report (unchanged), but only the super admin may file one
-- with admin fields filled in.
drop policy if exists error_reports_insert on public.error_reports;
create policy error_reports_insert on public.error_reports for insert
  with check (
    (select private.is_super_admin())
    or (
      status = 'open'
      and admin_notes is null and resolved_at is null and resolved_by is null
      and reported_to_developer is null and reported_to_developer_at is null
      and case when (select private.is_signed_in())
            then user_id is null or user_id = (select private.app_uid())
            else user_id is null and user_email is null
          end
    )
  );

-- ---------------------------------------------------------------------
-- S1-05: the parent site page and brand belong to Innovations admins.
-- ---------------------------------------------------------------------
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
      or (p_page = 'shop' and private.is_shop_admin());
$$;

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
      or (p_key = 'sportech-shop' and private.is_shop_admin());
$$;
