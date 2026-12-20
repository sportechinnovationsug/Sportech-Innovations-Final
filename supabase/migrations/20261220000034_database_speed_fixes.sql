-- Task 9.7: database speed fixes. Nobody's access changes.
--
-- 1. Tables that had a "<table>_select" rule and a "<table>_write" rule for ALL
--    actions: the write rule was also checked on every read. It is split into
--    separate insert, update and delete rules with exactly the same condition,
--    so reads check one rule only. Each "<table>_select" rule already allows
--    everything the write rule allowed for reading.
-- 2. course_interactions: the signed-in email is read once per query, not once per row.
-- 3. An index for the podcast episode -> topic proposal link.

drop policy if exists categories_write on public.categories;
create policy categories_insert on public.categories for insert with check ((select private.is_education_admin()));
create policy categories_update on public.categories for update using ((select private.is_education_admin())) with check ((select private.is_education_admin()));
create policy categories_delete on public.categories for delete using ((select private.is_education_admin()));

drop policy if exists company_categories_write on public.company_categories;
create policy company_categories_insert on public.company_categories for insert with check ((select private.is_super_admin()));
create policy company_categories_update on public.company_categories for update using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy company_categories_delete on public.company_categories for delete using ((select private.is_super_admin()));

drop policy if exists company_entries_write on public.company_entries;
create policy company_entries_insert on public.company_entries for insert with check ((select private.is_super_admin()));
create policy company_entries_update on public.company_entries for update using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy company_entries_delete on public.company_entries for delete using ((select private.is_super_admin()));

drop policy if exists innovations_nav_write on public.innovations_nav;
create policy innovations_nav_insert on public.innovations_nav for insert with check ((select private.is_innovations_admin()));
create policy innovations_nav_update on public.innovations_nav for update using ((select private.is_innovations_admin())) with check ((select private.is_innovations_admin()));
create policy innovations_nav_delete on public.innovations_nav for delete using ((select private.is_innovations_admin()));

drop policy if exists innovations_services_write on public.innovations_services;
create policy innovations_services_insert on public.innovations_services for insert with check ((select private.is_innovations_admin()));
create policy innovations_services_update on public.innovations_services for update using ((select private.is_innovations_admin())) with check ((select private.is_innovations_admin()));
create policy innovations_services_delete on public.innovations_services for delete using ((select private.is_innovations_admin()));

drop policy if exists lessons_write on public.lessons;
create policy lessons_insert on public.lessons for insert with check (((select private.is_education_admin()) and private.admin_has_education_service((select c.service_id from public.courses c where c.id = lessons.course_id))));
create policy lessons_update on public.lessons for update using (((select private.is_education_admin()) and private.admin_has_education_service((select c.service_id from public.courses c where c.id = lessons.course_id)))) with check (((select private.is_education_admin()) and private.admin_has_education_service((select c.service_id from public.courses c where c.id = lessons.course_id))));
create policy lessons_delete on public.lessons for delete using (((select private.is_education_admin()) and private.admin_has_education_service((select c.service_id from public.courses c where c.id = lessons.course_id))));

drop policy if exists news_articles_write on public.news_articles;
create policy news_articles_insert on public.news_articles for insert with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy news_articles_update on public.news_articles for update using (((select private.is_innovations_admin()) or (select private.is_education_admin()))) with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy news_articles_delete on public.news_articles for delete using (((select private.is_innovations_admin()) or (select private.is_education_admin())));

drop policy if exists news_categories_write on public.news_categories;
create policy news_categories_insert on public.news_categories for insert with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy news_categories_update on public.news_categories for update using (((select private.is_innovations_admin()) or (select private.is_education_admin()))) with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy news_categories_delete on public.news_categories for delete using (((select private.is_innovations_admin()) or (select private.is_education_admin())));

drop policy if exists partner_logos_write on public.partner_logos;
create policy partner_logos_insert on public.partner_logos for insert with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy partner_logos_update on public.partner_logos for update using (((select private.is_innovations_admin()) or (select private.is_education_admin()))) with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy partner_logos_delete on public.partner_logos for delete using (((select private.is_innovations_admin()) or (select private.is_education_admin())));

drop policy if exists pickup_locations_write on public.pickup_locations;
create policy pickup_locations_insert on public.pickup_locations for insert with check ((select private.is_shop_admin()));
create policy pickup_locations_update on public.pickup_locations for update using ((select private.is_shop_admin())) with check ((select private.is_shop_admin()));
create policy pickup_locations_delete on public.pickup_locations for delete using ((select private.is_shop_admin()));

drop policy if exists products_write on public.products;
create policy products_insert on public.products for insert with check ((select private.is_shop_admin()));
create policy products_update on public.products for update using ((select private.is_shop_admin())) with check ((select private.is_shop_admin()));
create policy products_delete on public.products for delete using ((select private.is_shop_admin()));

drop policy if exists services_write on public.services;
create policy services_insert on public.services for insert with check (((select private.is_education_admin()) and private.admin_has_education_service(id)));
create policy services_update on public.services for update using (((select private.is_education_admin()) and private.admin_has_education_service(id))) with check (((select private.is_education_admin()) and private.admin_has_education_service(id)));
create policy services_delete on public.services for delete using (((select private.is_education_admin()) and private.admin_has_education_service(id)));

drop policy if exists shop_delivery_zones_write on public.shop_delivery_zones;
create policy shop_delivery_zones_insert on public.shop_delivery_zones for insert with check ((select private.is_shop_admin()));
create policy shop_delivery_zones_update on public.shop_delivery_zones for update using ((select private.is_shop_admin())) with check ((select private.is_shop_admin()));
create policy shop_delivery_zones_delete on public.shop_delivery_zones for delete using ((select private.is_shop_admin()));

drop policy if exists site_branding_write on public.site_branding;
create policy site_branding_insert on public.site_branding for insert with check (private.can_admin_brand_key(id));
create policy site_branding_update on public.site_branding for update using (private.can_admin_brand_key(id)) with check (private.can_admin_brand_key(id));
create policy site_branding_delete on public.site_branding for delete using (private.can_admin_brand_key(id));

drop policy if exists site_content_write on public.site_content;
create policy site_content_insert on public.site_content for insert with check (private.can_admin_site_page(page_id));
create policy site_content_update on public.site_content for update using (private.can_admin_site_page(page_id)) with check (private.can_admin_site_page(page_id));
create policy site_content_delete on public.site_content for delete using (private.can_admin_site_page(page_id));

drop policy if exists sport_logos_write on public.sport_logos;
create policy sport_logos_insert on public.sport_logos for insert with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy sport_logos_update on public.sport_logos for update using (((select private.is_innovations_admin()) or (select private.is_education_admin()))) with check (((select private.is_innovations_admin()) or (select private.is_education_admin())));
create policy sport_logos_delete on public.sport_logos for delete using (((select private.is_innovations_admin()) or (select private.is_education_admin())));

drop policy if exists sports_write on public.sports;
create policy sports_insert on public.sports for insert with check ((select private.is_education_admin()));
create policy sports_update on public.sports for update using ((select private.is_education_admin())) with check ((select private.is_education_admin()));
create policy sports_delete on public.sports for delete using ((select private.is_education_admin()));

drop policy if exists course_interactions_select on public.course_interactions;
create policy course_interactions_select on public.course_interactions for select using (
  (select private.is_signed_in()) and (
    (select private.is_education_admin())
    or student_id = (select private.app_uid())
    or ((select private.is_educator()) and (
      instructor_id = (select private.app_uid())
      or (instructor_email is not null and lower(instructor_email) = lower(coalesce((select auth.jwt()) ->> 'email', '')))
    ))
  )
);

drop policy if exists course_interactions_update on public.course_interactions;
create policy course_interactions_update on public.course_interactions for update using (
  ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
  or (private.educator_has_service(service_id) and (
    instructor_id = (select private.app_uid())
    or (instructor_email is not null and lower(instructor_email) = lower(coalesce((select auth.jwt()) ->> 'email', '')))
  ))
) with check (true);

create index if not exists sportech_talks_topic_proposal_idx on public.sportech_talks (topic_proposal_id);
