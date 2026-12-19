-- =====================================================================
-- Hide draft podcast episodes from the public (task 5.1, closes S1-07)
-- ---------------------------------------------------------------------
-- Before: anyone could read every episode, showcase item and episode
-- chat, including drafts, by asking the database directly.
-- Now: visitors and listeners read only published episodes and showcase
-- items (and the chat of published episodes). Podcast admins, and the
-- host who created a draft, still read it.
-- =====================================================================

create or replace function private.can_read_talk(p_talk_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sportech_talks t
    where t.id = p_talk_id
      and (
        t.publication_status = 'published'
        or private.is_podcast_admin()
        or (private.is_signed_in() and t.created_by = private.app_uid())
      )
  );
$$;

drop policy if exists sportech_talks_select on public.sportech_talks;
create policy sportech_talks_select on public.sportech_talks for select
  using (
    publication_status = 'published'
    or (select private.is_podcast_admin())
    or ((select private.is_signed_in()) and created_by = (select private.app_uid()))
  );

drop policy if exists sportech_talk_showcase_select on public.sportech_talk_showcase;
create policy sportech_talk_showcase_select on public.sportech_talk_showcase for select
  using (
    publication_status = 'published'
    or (select private.is_podcast_admin())
    or ((select private.is_signed_in()) and created_by = (select private.app_uid()))
  );

drop policy if exists sportech_talk_messages_select on public.sportech_talk_messages;
create policy sportech_talk_messages_select on public.sportech_talk_messages for select
  using (private.can_read_talk(talk_id));
