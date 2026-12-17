-- =====================================================================
-- API exposure, Realtime and Storage
-- =====================================================================

-- ---------------------------------------------------------------------
-- Data API grants. RLS (enabled on every table) decides row access;
-- grants only decide which tables the API may touch at all.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant all on all tables in schema public to service_role;

-- Orders are created only through place_order().
revoke insert on public.orders from anon, authenticated;
-- Delivery zones and super admin list are read-only for clients.
revoke insert, update, delete on public.shop_delivery_zones from anon;

-- Fail loudly if any public table was created without RLS.
do $$
declare
  t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  loop
    raise exception 'Table public.% has Row Level Security disabled.', t.relname;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Realtime: tables the app listens to (today's Firestore onSnapshot)
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.live_sessions,
  public.live_session_messages,
  public.live_session_participants,
  public.live_session_rtc_peers,
  public.site_content,
  public.site_branding,
  public.innovations_nav,
  public.innovations_services,
  public.news_categories,
  public.news_articles,
  public.company_categories,
  public.company_entries,
  public.sportech_talks,
  public.sportech_talk_messages,
  public.sportech_talk_showcase;

-- ---------------------------------------------------------------------
-- Storage buckets (prepared for roadmap S2-06; today the app stores media
-- as data URLs inside rows, which keeps working unchanged).
--   public-media     : branding, shop, podcast, news, innovations images (public read)
--   avatars          : user avatars (signed-in read)
--   course-materials : learning materials (signed-in read, staff write)
--   submissions      : learner submissions (owner + grading staff)
-- Path convention: <bucket>/<owner-or-section>/<file>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-media', 'public-media', true, 26214400,
   array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml',
         'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/webm']),
  ('avatars', 'avatars', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('course-materials', 'course-materials', false, 104857600, null),
  ('submissions', 'submissions', false, 26214400, null)
on conflict (id) do nothing;

-- public-media/<platform-section>/<file>; each platform admin writes only its own folder
create or replace function private.can_write_public_media(p_section text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_section
    when 'shop' then private.is_shop_admin()
    when 'talks' then private.is_podcast_admin() or private.is_educator()
    when 'innovations' then private.is_innovations_admin()
    when 'news' then private.is_innovations_admin() or private.is_education_admin()
    when 'branding' then private.is_active_admin()
    when 'education' then private.is_education_admin()
    else false
  end;
$$;

create policy "public-media read" on storage.objects for select
  using (bucket_id = 'public-media');
create policy "public-media write" on storage.objects for insert
  with check (bucket_id = 'public-media' and private.can_write_public_media((storage.foldername(name))[1]));
create policy "public-media delete" on storage.objects for delete
  using (bucket_id = 'public-media' and private.can_write_public_media((storage.foldername(name))[1]));

-- avatars/<app_uid>/<file>
create policy "avatars read" on storage.objects for select
  using (bucket_id = 'avatars' and (select private.is_signed_in()));
create policy "avatars write own" on storage.objects for insert
  with check (bucket_id = 'avatars'
              and (storage.foldername(name))[1] = (select private.app_uid())
              and (select private.is_email_verified()));
create policy "avatars delete own" on storage.objects for delete
  using (bucket_id = 'avatars'
         and ((storage.foldername(name))[1] = (select private.app_uid()) or (select private.is_active_admin())));

-- course-materials/<course_id>/<file>
create policy "course-materials read" on storage.objects for select
  using (bucket_id = 'course-materials' and (select private.is_signed_in()));
create policy "course-materials write" on storage.objects for insert
  with check (bucket_id = 'course-materials'
              and ((select private.is_education_admin()) or (select private.is_educator())));
create policy "course-materials delete" on storage.objects for delete
  using (bucket_id = 'course-materials' and (select private.is_education_admin()));

-- submissions/<course_id>/<app_uid>/<file>
create policy "submissions read" on storage.objects for select
  using (bucket_id = 'submissions' and (
    (storage.foldername(name))[2] = (select private.app_uid())
    or (select private.is_education_admin())
    or (select private.is_educator())
  ));
create policy "submissions write own" on storage.objects for insert
  with check (bucket_id = 'submissions'
              and (storage.foldername(name))[2] = (select private.app_uid())
              and (select private.is_email_verified()));
create policy "submissions delete" on storage.objects for delete
  using (bucket_id = 'submissions' and (select private.is_education_admin()));

grant execute on all functions in schema private to anon, authenticated, service_role;
