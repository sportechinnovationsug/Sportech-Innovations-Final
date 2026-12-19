-- Task 5.2c: Podcast team members prepare, only a Podcast admin publishes
-- (security gap S4-01, part 3) and chat moderation updates are checked (S4-03).
--
-- Episodes, highlights and posters get a review step: a team member saves a
-- draft and sends it for review; a Podcast admin publishes it or sends it back
-- with a note. Team members work only in the podcast categories assigned to
-- them, cannot publish, unpublish or feature anything, and cannot change the
-- content of an item once it is published (they can still run the broadcast:
-- go live, end, attach the recording). An episode can be linked to one of the
-- member's approved topic proposals.

alter table public.sportech_talks
  add column if not exists review_status text not null default 'draft'
    check (review_status in ('draft', 'in_review', 'changes_requested', 'approved')),
  add column if not exists review_note text check (review_note is null or char_length(review_note) <= 1000),
  add column if not exists reviewed_by text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists topic_proposal_id text
    references public.podcast_topic_proposals (id) on delete set null;

alter table public.sportech_talk_showcase
  add column if not exists review_status text not null default 'draft'
    check (review_status in ('draft', 'in_review', 'changes_requested', 'approved')),
  add column if not exists review_note text check (review_note is null or char_length(review_note) <= 1000),
  add column if not exists reviewed_by text,
  add column if not exists reviewed_at timestamptz;

-- Everything already published counts as approved.
update public.sportech_talks set review_status = 'approved' where publication_status = 'published';
update public.sportech_talk_showcase set review_status = 'approved' where publication_status = 'published';

create index if not exists sportech_talks_review_status_idx on public.sportech_talks (review_status);
create index if not exists sportech_talk_showcase_review_status_idx on public.sportech_talk_showcase (review_status);

create or replace function private.guard_podcast_review()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_talk boolean := tg_table_name = 'sportech_talks';
  me text := private.app_uid();
  old_json jsonb;
  new_json jsonb;
  col text;
  -- Episode fields a team member cannot change once the episode is published.
  locked_talk_cols text[] := array[
    'title', 'topic_theme', 'description', 'domain', 'language', 'podcast_category',
    'sport_topic', 'series_name', 'season_number', 'episode_number', 'tags', 'target_apps',
    'speaker_name', 'speaker_role', 'speaker_organization', 'speaker_bio', 'thumbnail_url',
    'highlight_video_url', 'delivery_mode', 'scheduled_start', 'topic_proposal_id'
  ];
begin
  -- Older save paths that replace the whole row send no review fields.
  if new.review_status is null then
    new.review_status := case when tg_op = 'UPDATE' then old.review_status else 'draft' end;
  end if;

  if private.is_trusted_backend() then
    return new;
  end if;

  -- Podcast admins publish, send back and feature; the database stamps the decision.
  if private.is_podcast_admin() then
    if new.publication_status = 'published'
       and (tg_op = 'INSERT' or old.publication_status is distinct from 'published' or new.review_status <> 'approved') then
      new.review_status := 'approved';
      new.reviewed_by := me;
      new.reviewed_at := now();
    elsif new.publication_status = 'draft' and new.review_status = 'approved' then
      new.review_status := 'draft';
    end if;
    if tg_op = 'UPDATE' and new.review_status = 'changes_requested'
       and (old.review_status is distinct from 'changes_requested' or new.review_note is distinct from old.review_note) then
      new.reviewed_by := me;
      new.reviewed_at := now();
    end if;
    return new;
  end if;

  -- Team members (the row-level rules already require an active team member
  -- working on their own item).
  if new.podcast_category is null or not private.podcast_team_has_category(new.podcast_category) then
    perform private.deny('You can only work on the podcast categories assigned to you.');
  end if;

  -- (Read through jsonb: highlights and posters have no topic link.)
  if is_talk and (to_jsonb(new) ->> 'topic_proposal_id') is not null
     and (tg_op = 'INSERT' or (to_jsonb(new) ->> 'topic_proposal_id') is distinct from (to_jsonb(old) ->> 'topic_proposal_id')) then
    if not exists (
      select 1 from public.podcast_topic_proposals p
      where p.id = to_jsonb(new) ->> 'topic_proposal_id' and p.proposed_by = me and p.status = 'approved'
    ) then
      perform private.deny('An episode can only be linked to one of your approved topics.');
    end if;
  end if;

  if tg_op = 'INSERT' then
    if new.publication_status <> 'draft' then
      perform private.deny('A Podcast admin publishes podcast items. Save it as a draft and send it for review.');
    end if;
    if new.review_status not in ('draft', 'in_review') then
      perform private.deny('Only a Podcast admin can approve or send back podcast items.');
    end if;
    new.featured := false;
    new.review_note := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    return new;
  end if;

  -- The review decision belongs to the Podcast admin.
  new.review_note := old.review_note;
  new.reviewed_by := old.reviewed_by;
  new.reviewed_at := old.reviewed_at;

  if new.publication_status is distinct from old.publication_status then
    perform private.deny('Only a Podcast admin can publish or unpublish podcast items.');
  end if;
  if new.featured is distinct from old.featured then
    perform private.deny('Only a Podcast admin can feature podcast items.');
  end if;
  if new.review_status is distinct from old.review_status
     and not (new.review_status in ('draft', 'in_review')
              and old.review_status in ('draft', 'in_review', 'changes_requested')) then
    perform private.deny('Only a Podcast admin can approve or send back podcast items.');
  end if;

  if old.publication_status = 'published' then
    old_json := to_jsonb(old);
    new_json := to_jsonb(new);
    if is_talk then
      foreach col in array locked_talk_cols loop
        if (old_json -> col) is distinct from (new_json -> col) then
          perform private.deny('This episode is published. Ask a Podcast admin to unpublish it before changing it.');
        end if;
      end loop;
    elsif (old_json - 'updated_at') is distinct from (new_json - 'updated_at') then
      perform private.deny('This item is published. Ask a Podcast admin to unpublish it before changing it.');
    end if;
  end if;

  return new;
end;
$$;

create trigger sportech_talks_guard_review
  before insert or update on public.sportech_talks
  for each row execute function private.guard_podcast_review();

create trigger sportech_talk_showcase_guard_review
  before insert or update on public.sportech_talk_showcase
  for each row execute function private.guard_podcast_review();

-- S4-03: moderators (Podcast admins and the episode's host) may only pin or
-- answer a chat message, not rewrite it.
create or replace function private.guard_talk_message_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then
    return new;
  end if;
  if (to_jsonb(new) - 'is_pinned' - 'is_answered') is distinct from (to_jsonb(old) - 'is_pinned' - 'is_answered') then
    perform private.deny('Chat messages can only be pinned or marked as answered.');
  end if;
  return new;
end;
$$;

create trigger sportech_talk_messages_guard_moderation
  before update on public.sportech_talk_messages
  for each row execute function private.guard_talk_message_moderation();

-- Team members may delete only their own items that are not published:
-- taking a published item down is a Podcast admin's decision.
drop policy if exists sportech_talks_delete on public.sportech_talks;
create policy sportech_talks_delete on public.sportech_talks for delete
  using (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member())
        and created_by = (select private.app_uid())
        and publication_status <> 'published')
  );

drop policy if exists sportech_talk_showcase_delete on public.sportech_talk_showcase;
create policy sportech_talk_showcase_delete on public.sportech_talk_showcase for delete
  using (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member())
        and created_by = (select private.app_uid())
        and publication_status <> 'published')
  );
