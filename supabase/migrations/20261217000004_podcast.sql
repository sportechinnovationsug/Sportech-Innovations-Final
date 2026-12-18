-- =====================================================================
-- Sportech Podcast
-- Firestore: sportech_talks (+messages), sportech_talk_showcase
-- =====================================================================

create table public.sportech_talks (
  id text primary key check (private.is_valid_id(id)),
  title text not null check (char_length(title) between 1 and 200),
  topic_theme text not null,
  description text,
  domain text not null,
  language text,
  podcast_category text,
  sport_topic text,
  media_kind text,
  podcast_format text,
  series_name text,
  season_number numeric,
  episode_number numeric,
  tags jsonb,
  target_apps text[] not null,
  speaker_name text not null,
  speaker_role text not null,
  speaker_organization text,
  speaker_bio text,
  thumbnail_url text,
  highlight_video_url text,
  delivery_mode text not null,
  status text not null check (status in ('scheduled', 'live', 'recorded', 'pending_upload', 'ended')),
  stream_url text,
  recording_url text,
  audio_url text,
  youtube_channel_url text,
  youtube_detected_video_id text,
  auto_start_on_you_tube_live boolean,
  listening_started_at timestamptz,
  scheduled_start text,
  duration_minutes numeric,
  started_at timestamptz,
  ended_at timestamptz,
  publication_status text not null check (publication_status in ('published', 'draft')),
  featured boolean,
  created_by text not null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create table public.sportech_talk_messages (
  talk_id text not null references public.sportech_talks (id) on delete cascade,
  id text not null check (private.is_valid_id(id)),
  user_id text not null,
  sender_name text not null check (char_length(sender_name) between 1 and 120),
  sender_role text not null check (sender_role in ('learner', 'educator', 'admin')),
  type text not null check (type in ('comment', 'question', 'highlight')),
  text text not null check (char_length(text) between 1 and 1500),
  is_pinned boolean,
  is_answered boolean,
  created_at timestamptz not null default now(),
  primary key (talk_id, id)
);

create table public.sportech_talk_showcase (
  id text primary key check (private.is_valid_id(id)),
  kind text not null check (kind in ('video_highlight', 'upcoming_poster')),
  media_kind text check (media_kind in ('video', 'audio')),
  content_format text,
  title text not null check (char_length(title) between 1 and 200),
  caption text,
  badge_text text,
  show_badge boolean,
  eyebrow_text text,
  show_overlay_text boolean,
  action_buttons jsonb,
  domain text not null,
  language text,
  podcast_category text,
  sport_topic text,
  target_apps text[] not null,
  speaker_name text,
  speaker_role text,
  image_url text,
  video_url text,
  audio_url text,
  duration_label text,
  event_date_label text,
  aspect_orientation text,
  linked_talk_id text,
  featured boolean not null default false,
  display_order numeric not null default 0,
  publication_status text not null check (publication_status in ('published', 'draft')),
  created_by text not null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

alter table public.sportech_talks enable row level security;
alter table public.sportech_talk_messages enable row level security;
alter table public.sportech_talk_showcase enable row level security;

-- PARITY GAP (S1-07): drafts are readable by everyone, as in Firestore today.
create policy sportech_talks_select on public.sportech_talks for select using (true);

-- PARITY GAP (S4-01): any Education educator can author podcast episodes.
create policy sportech_talks_insert on public.sportech_talks for insert
  with check (
    (select private.is_podcast_admin())
    or ((select private.is_educator()) and created_by = (select private.app_uid()))
  );
create policy sportech_talks_update on public.sportech_talks for update
  using (
    (select private.is_podcast_admin())
    or ((select private.is_educator()) and created_by = (select private.app_uid()))
  )
  with check (true);
create policy sportech_talks_delete on public.sportech_talks for delete
  using (
    (select private.is_podcast_admin())
    or ((select private.is_educator()) and created_by = (select private.app_uid()))
  );
create trigger sportech_talks_guard_identity
  before update on public.sportech_talks
  for each row execute function private.guard_immutable_columns('id', 'created_by', 'created_at');

create or replace function private.is_talk_owner(p_talk_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_educator() and exists (
    select 1 from public.sportech_talks t
    where t.id = p_talk_id and t.created_by = private.app_uid()
  );
$$;

create policy sportech_talk_messages_select on public.sportech_talk_messages for select using (true);
create policy sportech_talk_messages_insert on public.sportech_talk_messages for insert
  with check (
    (select private.is_signed_in())
    and user_id = (select private.app_uid())
    and (type <> 'highlight' or (select private.is_podcast_admin()) or private.is_talk_owner(talk_id))
  );
-- PARITY GAP (S4-03): moderation updates are not field-validated.
create policy sportech_talk_messages_update on public.sportech_talk_messages for update
  using ((select private.is_podcast_admin()) or private.is_talk_owner(talk_id))
  with check (true);
create policy sportech_talk_messages_delete on public.sportech_talk_messages for delete
  using (
    (select private.is_podcast_admin())
    or private.is_talk_owner(talk_id)
    or user_id = (select private.app_uid())
  );

create policy sportech_talk_showcase_select on public.sportech_talk_showcase for select using (true);
create policy sportech_talk_showcase_insert on public.sportech_talk_showcase for insert
  with check (
    (select private.is_podcast_admin())
    or ((select private.is_educator()) and created_by = (select private.app_uid()))
  );
create policy sportech_talk_showcase_update on public.sportech_talk_showcase for update
  using (
    (select private.is_podcast_admin())
    or ((select private.is_educator()) and created_by = (select private.app_uid()))
  )
  with check (true);
create policy sportech_talk_showcase_delete on public.sportech_talk_showcase for delete
  using (
    (select private.is_podcast_admin())
    or ((select private.is_educator()) and created_by = (select private.app_uid()))
  );
create trigger sportech_talk_showcase_guard_identity
  before update on public.sportech_talk_showcase
  for each row execute function private.guard_immutable_columns('id', 'created_by', 'created_at');

grant execute on all functions in schema private to anon, authenticated, service_role;
