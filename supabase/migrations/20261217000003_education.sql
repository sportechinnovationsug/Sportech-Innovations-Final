-- =====================================================================
-- Sportech Education
-- Firestore: services, sports, categories, courses (+lessons),
-- learning_materials, submissions, enrolments, progress,
-- course_interactions, course_suggestions, live_sessions (+messages,
-- participants, rtc_peers), certificates (+verifications),
-- transcripts (+verifications)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------
create table public.services (
  id text primary key check (private.is_valid_id(id)),
  name text check (char_length(name) <= 140),
  slug text,
  tagline text,
  description text check (char_length(description) <= 4000),
  image text,
  icon text,
  publication_status text check (publication_status in ('published', 'draft')),
  sort_order numeric,
  features jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create table public.sports (
  id text primary key check (private.is_valid_id(id)),
  name text check (char_length(name) <= 140),
  slug text,
  description text check (char_length(description) <= 4000),
  image text,
  icon text,
  coaching_topics jsonb,
  key_competencies jsonb,
  publication_status text check (publication_status in ('published', 'draft')),
  sort_order numeric,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

-- Also holds the catalogue meta document (deletedCategoryIds lives in `extra`).
create table public.categories (
  id text primary key check (private.is_valid_id(id)),
  name text check (char_length(name) <= 140),
  slug text,
  description text,
  icon text,
  color text,
  service_id text,
  sort_order numeric,
  course_count integer,
  subcategories jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create table public.courses (
  id text primary key check (private.is_valid_id(id)),
  title text,
  slug text,
  service_id text not null
    check (service_id in ('code-academy', 'athlete-education', 'coach-education', 'referees-academy')),
  sport_id text,
  category text,
  subcategory_id text,
  subcategory text,
  year text,
  semester text,
  description text,
  learning_objectives jsonb,
  level text,
  duration text,
  prerequisites text,
  delivery_mode text,
  thumbnail text,
  publication_status text check (publication_status in ('published', 'draft')),
  instructor_id text,
  instructor_name text,
  instructor_role text,
  instructor_email text,
  lesson_count integer,
  is_free boolean,
  price_ugx numeric check (price_ugx is null or price_ugx >= 0),
  price_usd numeric,
  exchange_rate_ugx_per_usd numeric,
  exchange_rate_updated_at timestamptz,
  learning_outcomes jsonb,
  competences jsonb,
  learning_tools jsonb,
  pedagogical_methods jsonb,
  assessment_criteria jsonb,
  quality_watchpoints jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index courses_service_idx on public.courses (service_id);
create index courses_instructor_email_idx on public.courses (lower(instructor_email));

-- Firestore subcollection courses/{courseId}/lessons/{lessonId}
create table public.lessons (
  course_id text not null references public.courses (id) on delete cascade,
  id text not null check (private.is_valid_id(id)),
  category text,
  subcategory_id text,
  subcategory text,
  year text,
  semester text,
  title text,
  description text,
  content text,
  content_type text,
  sort_order numeric,
  estimated_duration text,
  key_takeaways jsonb,
  publication_status text check (publication_status in ('published', 'draft')),
  instructor_id text,
  instructor_name text,
  instructor_role text,
  instructor_email text,
  topics jsonb,
  videos jsonb,
  resources jsonb,
  links jsonb,
  books jsonb,
  exercises jsonb,
  quiz_questions jsonb,
  reading_material text,
  fee_percentage numeric,
  learning_outcomes jsonb,
  competences jsonb,
  learning_tools jsonb,
  pedagogical_methods jsonb,
  assessment_criteria jsonb,
  prerequisites jsonb,
  quality_watchpoints jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  primary key (course_id, id)
);

-- ---------------------------------------------------------------------
-- Learning materials & submissions
-- ---------------------------------------------------------------------
-- Same accepted values as firestore.rules isSafeAttachmentOrMediaValue()
create or replace function private.is_safe_media_value(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is null
      or p_value = ''
      or (p_value ~ '^https?://[^\s]+$' and p_value !~ '^https?://[^/]*@.*')
      or p_value ~ '^/[^/\s]+.*$'
      or p_value ~ '^data:(application/pdf|application/msword|application/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|application/vnd\.ms-(excel|powerpoint)|application/zip|text/(plain|csv)|image/(png|jpeg|jpg|webp|gif|avif)|video/(mp4|webm|ogg)|audio/(mpeg|mp3|wav|ogg|mp4|webm));base64,[A-Za-z0-9+/=]+$';
$$;

create table public.learning_materials (
  id text primary key check (private.is_valid_id(id)),
  course_id text,
  course_title text,
  service_id text,
  category text,
  subcategory_id text,
  subcategory text,
  year text,
  semester text,
  lesson_id text,
  lesson_title text,
  topic_id text,
  topic_title text,
  subtopic_id text,
  subtopic_title text,
  title text,
  description text,
  type text check (type in ('assignment', 'test', 'project', 'question', 'quiz', 'document', 'video', 'audio', 'tactical_diagram')),
  content text,
  media_url text check (private.is_safe_media_value(media_url)),
  attachment_url text check (private.is_safe_media_value(attachment_url)),
  is_gradable boolean,
  quiz_data jsonb,
  total_points numeric,
  due_date text,
  resource_links jsonb,
  format text,
  duration text,
  page_count integer,
  publication_status text check (publication_status in ('published', 'draft')),
  approval_status text check (approval_status in ('pending_approval', 'approved', 'rejected')),
  submitted_by_role text,
  submitted_by_id text,
  submitted_by_name text,
  approval_notes text,
  reviewed_by_id text,
  reviewed_by_name text,
  reviewed_at timestamptz,
  live_session_id text,
  qa_delivery_ack jsonb,
  created_by text,
  created_by_name text,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index learning_materials_course_idx on public.learning_materials (course_id);
create index learning_materials_submitter_idx on public.learning_materials (submitted_by_id);

create table public.submissions (
  id text primary key check (private.is_valid_id(id)),
  material_id text,
  material_title text,
  course_id text,
  course_title text,
  service_id text,
  lesson_id text,
  lesson_title text,
  topic_id text,
  topic_title text,
  user_id text not null,
  learner_name text,
  learner_email text,
  submission_type text,
  submission_method text,
  submitted_at timestamptz,
  content text,
  attachment_url text check (private.is_safe_media_value(attachment_url)),
  attachment_name text,
  attachment_type text,
  attachment_size text,
  attachment_storage_key text,
  attachment_sha256 text,
  attachment_scan_status text check (attachment_scan_status in ('verified_clean', 'pending_scan', 'quarantined')),
  external_link text,
  external_link_platform text,
  quiz_answers jsonb,
  status text check (status in ('pending', 'graded', 'revision_requested')),
  score numeric,
  max_score numeric,
  percentage numeric,
  grade_letter text,
  feedback text,
  graded_by text,
  graded_by_name text,
  graded_at timestamptz,
  grade_approval_status text check (grade_approval_status in ('pending_approval', 'approved', 'rejected')),
  grade_review_notes text,
  grade_reviewed_by_id text,
  grade_reviewed_by_name text,
  grade_reviewed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index submissions_user_idx on public.submissions (user_id);
create index submissions_service_idx on public.submissions (service_id);

-- ---------------------------------------------------------------------
-- Enrolments & progress  (ids are `${appUid}_${courseId}` as today)
-- ---------------------------------------------------------------------
create table public.enrolments (
  id text primary key check (private.is_valid_id(id)),
  user_id text not null,
  course_id text not null,
  course_title text,
  service_id text,
  status text check (status in ('active', 'completed', 'cancelled', 'pending_payment')),
  access_scope text check (access_scope in ('full', 'partial_units')),
  paid_unit_ids jsonb,
  paid_amount_ugx numeric,
  paid_amount_usd numeric,
  paid_percentage numeric,
  payment_orders jsonb,
  enrolled_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index enrolments_user_idx on public.enrolments (user_id);
create index enrolments_course_idx on public.enrolments (course_id);

create table public.progress (
  id text primary key check (private.is_valid_id(id)),
  user_id text not null,
  course_id text not null,
  lesson_id text not null,
  service_id text,
  completion_status text check (completion_status in ('in_progress', 'completed')),
  completed_at timestamptz,
  completed_material_ids jsonb,
  watched_video_ids jsonb,
  last_material_id text,
  last_material_title text,
  last_studied_at timestamptz,
  time_spent_seconds numeric check (time_spent_seconds is null or time_spent_seconds between 0 and 10000000),
  material_time_seconds jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index progress_user_idx on public.progress (user_id);

-- Is the caller actively enrolled in this course? (used by many rules)
create or replace function private.has_active_enrolment(p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.enrolments e
    where e.id = private.app_uid() || '_' || p_course_id and e.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------
-- Interactions & suggestions
-- ---------------------------------------------------------------------
create table public.course_interactions (
  id text primary key check (private.is_valid_id(id)),
  type text check (type in ('question', 'enquiry', 'praise')),
  thumbs_up boolean,
  praise_tag text,
  sentiment_label text,
  course_id text,
  course_title text,
  service_id text,
  lesson_id text,
  lesson_title text,
  topic_id text,
  topic_title text,
  material_id text,
  material_title text,
  material_type text,
  instructor_id text,
  instructor_name text,
  instructor_email text,
  instructor_role text,
  student_id text not null,
  student_name text,
  student_email text,
  subject text,
  message text check (char_length(message) <= 2000),
  instructor_reply text,
  replied_by_id text,
  replied_by_name text,
  replied_at timestamptz,
  status text,
  reply_approval_status text,
  pending_status text,
  reply_review_notes text,
  reply_reviewed_by_id text,
  reply_reviewed_by_name text,
  reply_reviewed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index course_interactions_student_idx on public.course_interactions (student_id);
create index course_interactions_instructor_idx on public.course_interactions (instructor_id);

create table public.course_suggestions (
  id text primary key check (private.is_valid_id(id)),
  course_id text,
  course_title text,
  service_id text,
  lesson_id text,
  lesson_title text,
  material_id text,
  material_title text,
  target_type text,
  suggestion_type text check (suggestion_type in ('addition', 'correction', 'suggestion')),
  subject text check (char_length(subject) <= 200),
  message text check (char_length(message) <= 3000),
  educator_id text not null,
  educator_name text,
  educator_email text,
  status text check (status in ('pending_approval', 'approved', 'implemented', 'rejected')),
  admin_notes text,
  reviewed_by_id text,
  reviewed_by_name text,
  reviewed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------
-- Live lectures
-- ---------------------------------------------------------------------
create table public.live_sessions (
  id text primary key check (private.is_valid_id(id)),
  course_id text not null,
  course_title text,
  service_id text not null,
  lesson_id text,
  lesson_title text,
  topic_id text,
  topic_title text,
  subtopic_id text,
  subtopic_title text,
  title text not null,
  description text,
  instructor_id text not null,
  instructor_name text,
  instructor_email text,
  scheduled_start text not null,
  duration_minutes numeric not null,
  status text not null check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  stream_mode text not null check (stream_mode in ('webrtc_broadcast', 'jitsi_room', 'external_stream')),
  stream_url text,
  recording_url text,
  archived_material_id text,
  jitsi_room_name text,
  started_at timestamptz,
  ended_at timestamptz,
  auto_start_on_you_tube_live boolean,
  youtube_channel_url text,
  listening_started_at timestamptz,
  youtube_detected_video_id text,
  qa_delivery_ack jsonb,
  created_by text not null,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create table public.live_session_messages (
  session_id text not null references public.live_sessions (id) on delete cascade,
  id text not null check (private.is_valid_id(id)),
  user_id text not null,
  sender_name text,
  sender_role text,
  type text check (type in ('chat', 'question', 'announcement')),
  text text,
  is_answered boolean,
  is_pinned boolean,
  created_at timestamptz default now(),
  extra jsonb not null default '{}'::jsonb,
  primary key (session_id, id)
);

create table public.live_session_participants (
  session_id text not null references public.live_sessions (id) on delete cascade,
  user_id text not null check (private.is_valid_id(user_id)),
  display_name text,
  role text,
  is_online boolean,
  hand_raised boolean,
  hand_raised_at timestamptz,
  joined_at timestamptz,
  last_seen_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  primary key (session_id, user_id)
);

create table public.live_session_rtc_peers (
  session_id text not null references public.live_sessions (id) on delete cascade,
  viewer_id text not null check (private.is_valid_id(viewer_id)),
  viewer_name text,
  connection_epoch numeric,
  offer_sdp text,
  answer_sdp text,
  host_ice_candidates jsonb,
  viewer_ice_candidates jsonb,
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  primary key (session_id, viewer_id)
);

create or replace function private.is_live_session_host(p_session_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.live_sessions s
    where s.id = p_session_id
      and (
        private.admin_has_education_service(s.service_id)
        or (private.is_educator()
            and (s.instructor_id = private.app_uid() or s.created_by = private.app_uid()))
      )
  );
$$;

-- ---------------------------------------------------------------------
-- Certificates & transcripts
-- issued_at stays TEXT: it is part of the signed security fingerprint.
-- ---------------------------------------------------------------------
create table public.certificates (
  id text primary key check (private.is_valid_id(id)),
  verification_id text not null,
  user_id text not null,
  recipient_name text not null,
  course_id text not null,
  course_title text not null,
  service_id text not null,
  category text,
  subcategory text,
  sport_id text,
  level text,
  duration text,
  instructor_name text,
  instructor_role text,
  completed_units_count numeric,
  total_units_count numeric,
  approved_score_percent numeric,
  approved_grade_letter text,
  status text not null check (status in ('active', 'revoked')),
  issued_at text not null,
  issued_by text not null check (issued_by in ('system_completion', 'admin')),
  issued_by_uid text,
  security_fingerprint text not null,
  revoked_at timestamptz,
  revoked_by_uid text,
  revoked_by_name text,
  revoked_reason text,
  reinstated_at timestamptz,
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index certificates_user_idx on public.certificates (user_id);
create index certificates_verification_idx on public.certificates (verification_id);

create table public.certificate_verifications (
  cert_id text not null references public.certificates (id) on delete cascade,
  id text not null check (private.is_valid_id(id)),
  verified_at timestamptz not null default now(),
  outcome text not null,
  verifier_type text not null,
  primary key (cert_id, id)
);

create table public.transcripts (
  id text primary key check (private.is_valid_id(id)),
  verification_id text not null,
  user_id text not null,
  student_name text not null,
  transcript_type text not null check (transcript_type in ('partial', 'full')),
  scope_course_id text,
  scope_label text not null,
  courses jsonb not null,
  total_courses_count numeric not null,
  completed_units_total numeric not null,
  total_units_across_scope numeric not null,
  graded_units_count numeric not null,
  overall_average_percent numeric,
  overall_grade_letter text not null,
  cgpa numeric,
  gpa_scale text not null,
  academic_standing text not null,
  status text not null check (status in ('active', 'revoked')),
  issued_at text not null,
  issued_by text not null check (issued_by in ('system_transcript', 'admin')),
  issued_by_uid text,
  security_fingerprint text not null,
  revoked_at timestamptz,
  revoked_by_uid text,
  revoked_by_name text,
  revoked_reason text,
  reinstated_at timestamptz,
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index transcripts_user_idx on public.transcripts (user_id);

create table public.transcript_verifications (
  transcript_id text not null references public.transcripts (id) on delete cascade,
  id text not null check (private.is_valid_id(id)),
  verified_at timestamptz not null default now(),
  outcome text not null,
  verifier_type text not null,
  primary key (transcript_id, id)
);

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.services enable row level security;
alter table public.sports enable row level security;
alter table public.categories enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.learning_materials enable row level security;
alter table public.submissions enable row level security;
alter table public.enrolments enable row level security;
alter table public.progress enable row level security;
alter table public.course_interactions enable row level security;
alter table public.course_suggestions enable row level security;
alter table public.live_sessions enable row level security;
alter table public.live_session_messages enable row level security;
alter table public.live_session_participants enable row level security;
alter table public.live_session_rtc_peers enable row level security;
alter table public.certificates enable row level security;
alter table public.certificate_verifications enable row level security;
alter table public.transcripts enable row level security;
alter table public.transcript_verifications enable row level security;

-- Catalogue: public read; Education admins write
create policy services_select on public.services for select using (true);
create policy services_write on public.services for all
  using ((select private.is_education_admin()) and private.admin_has_education_service(id))
  with check ((select private.is_education_admin()) and private.admin_has_education_service(id));

create policy sports_select on public.sports for select using (true);
create policy sports_write on public.sports for all
  using ((select private.is_education_admin()))
  with check ((select private.is_education_admin()));

create policy categories_select on public.categories for select using (true);
create policy categories_write on public.categories for all
  using ((select private.is_education_admin()))
  with check ((select private.is_education_admin()));

create policy courses_select on public.courses for select using (true);
create policy courses_insert on public.courses for insert
  with check ((select private.is_education_admin()) and private.admin_has_education_service(service_id));
create policy courses_update on public.courses for update
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
  with check (private.admin_has_education_service(service_id));
create policy courses_delete on public.courses for delete
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id));

create policy lessons_select on public.lessons for select using (true);
create policy lessons_write on public.lessons for all
  using (
    (select private.is_education_admin())
    and private.admin_has_education_service((select c.service_id from public.courses c where c.id = course_id))
  )
  with check (
    (select private.is_education_admin())
    and private.admin_has_education_service((select c.service_id from public.courses c where c.id = course_id))
  );

-- Learning materials (union of Firestore get + list rules)
create policy learning_materials_select on public.learning_materials for select
  using (
    publication_status = 'published'
    or (select private.is_education_admin())
    or ((select private.is_educator())
        and (submitted_by_id = (select private.app_uid()) or private.educator_has_service(service_id)))
  );

create or replace function private.is_own_live_session(p_session_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_valid_id(p_session_id) and exists (
    select 1 from public.live_sessions s
    where s.id = p_session_id
      and (s.instructor_id = private.app_uid() or s.created_by = private.app_uid())
  );
$$;

create policy learning_materials_insert on public.learning_materials for insert
  with check (
    (
      (select private.is_education_admin())
      and private.admin_has_education_service(service_id)
      and (publication_status is distinct from 'published' or approval_status is null or approval_status = 'approved')
    ) or (
      private.educator_has_service(service_id)
      and approval_status = 'pending_approval'
      and publication_status = 'draft'
      and submitted_by_id = (select private.app_uid())
    ) or (
      private.educator_has_service(service_id)
      and type = 'video' and is_gradable = false
      and approval_status = 'approved' and publication_status = 'published'
      and submitted_by_id = (select private.app_uid())
      and private.is_own_live_session(live_session_id)
    )
  );

create policy learning_materials_update on public.learning_materials for update
  using (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or ((select private.is_educator()) and submitted_by_id = (select private.app_uid()))
  )
  with check (
    (
      (select private.is_education_admin())
      and private.admin_has_education_service(service_id)
      and (publication_status is distinct from 'published' or approval_status is null or approval_status = 'approved')
    ) or (
      private.educator_has_service(service_id)
      and approval_status = 'pending_approval'
      and publication_status = 'draft'
      and submitted_by_id = (select private.app_uid())
    ) or (
      private.educator_has_service(service_id)
      and type = 'video' and is_gradable = false
      and approval_status = 'approved' and publication_status = 'published'
      and submitted_by_id = (select private.app_uid())
      and private.is_own_live_session(live_session_id)
    )
  );

create policy learning_materials_delete on public.learning_materials for delete
  using (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or ((select private.is_educator())
        and approval_status is distinct from 'approved'
        and submitted_by_id = (select private.app_uid()))
  );

-- Submissions
create policy submissions_select on public.submissions for select
  using (
    (select private.is_not_suspended()) and (
      user_id = (select private.app_uid())
      or (select private.is_education_admin())
      or private.educator_has_service(service_id)
    )
  );

create or replace function private.is_published_quiz(p_material_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learning_materials m
    where m.id = p_material_id and m.type = 'quiz' and m.publication_status = 'published'
  );
$$;

create policy submissions_insert on public.submissions for insert
  with check (
    (select private.is_signed_in())
    and (select private.is_not_suspended())
    and user_id = (select private.app_uid())
    and private.has_active_enrolment(course_id)
    and coalesce(attachment_scan_status, 'pending_scan') in ('verified_clean', 'pending_scan')
    and grade_approval_status is null and grade_reviewed_by_id is null
    and grade_reviewed_by_name is null and grade_reviewed_at is null
    and grade_review_notes is null and graded_by is null
    and graded_by_name is null and graded_at is null
    and (
      status = 'pending'
      or (submission_method = 'interactive_quiz' and status = 'graded'
          and private.is_published_quiz(material_id))
    )
  );

create policy submissions_update on public.submissions for update
  using (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or private.educator_has_service(service_id)
    or (user_id = (select private.app_uid()) and (select private.is_not_suspended()))
  )
  with check (true); -- branch rules enforced by guard_submission_update()

create policy submissions_delete on public.submissions for delete
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id));

create or replace function private.guard_submission_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.app_uid();
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  admin_ok boolean;
  educator_ok boolean;
  learner_ok boolean;
begin
  if private.is_trusted_backend() then return new; end if;

  admin_ok := private.is_education_admin() and private.admin_has_education_service(old.service_id);

  educator_ok := private.educator_has_service(old.service_id)
    and new.grade_approval_status = 'pending_approval'
    and new.graded_by = me
    and new.user_id = old.user_id
    and new.course_id is not distinct from old.course_id
    and new.material_id is not distinct from old.material_id
    and new.grade_reviewed_by_id is not distinct from old.grade_reviewed_by_id
    and new.grade_reviewed_by_name is not distinct from old.grade_reviewed_by_name
    and new.grade_reviewed_at is not distinct from old.grade_reviewed_at
    and new.grade_review_notes is not distinct from old.grade_review_notes;

  learner_ok := old.user_id = me
    and private.is_not_suspended()
    and new.user_id = old.user_id
    and coalesce(old.grade_approval_status, '') <> 'approved'
    and (o -> 'course_id') is not distinct from (n -> 'course_id')
    and (o -> 'material_id') is not distinct from (n -> 'material_id')
    and (o -> 'grade_approval_status') is not distinct from (n -> 'grade_approval_status')
    and (o -> 'grade_reviewed_by_id') is not distinct from (n -> 'grade_reviewed_by_id')
    and (o -> 'grade_reviewed_by_name') is not distinct from (n -> 'grade_reviewed_by_name')
    and (o -> 'grade_reviewed_at') is not distinct from (n -> 'grade_reviewed_at')
    and (o -> 'grade_review_notes') is not distinct from (n -> 'grade_review_notes')
    and (o -> 'graded_by') is not distinct from (n -> 'graded_by')
    and (o -> 'graded_by_name') is not distinct from (n -> 'graded_by_name')
    and (o -> 'graded_at') is not distinct from (n -> 'graded_at')
    and (
      (old.submission_method = 'interactive_quiz'
        and new.submission_method = 'interactive_quiz'
        and new.status = 'graded')
      or (
        coalesce(old.status, '') <> 'graded'
        and new.status = 'pending'
        and (o -> 'score') is not distinct from (n -> 'score')
        and (o -> 'max_score') is not distinct from (n -> 'max_score')
        and (o -> 'percentage') is not distinct from (n -> 'percentage')
        and (o -> 'grade_letter') is not distinct from (n -> 'grade_letter')
        and (o -> 'feedback') is not distinct from (n -> 'feedback')
      )
    );

  if not (admin_ok or educator_ok or learner_ok) then
    perform private.deny('You do not have permission to make this change to the submission.');
  end if;
  return new;
end;
$$;

create trigger submissions_guard_update
  before update on public.submissions
  for each row execute function private.guard_submission_update();

-- Enrolments
create policy enrolments_select on public.enrolments for select
  using (
    (select private.is_signed_in()) and (
      user_id = (select private.app_uid())
      or id like (select private.app_uid()) || '\_%'
      or (select private.is_education_admin())
      or private.educator_has_service(service_id)
    )
  );

-- PARITY GAP (S1-12): a learner unlocks a paid course by declaring
-- paid_amount_ugx >= price. No payment is verified yet.
create or replace function private.enrolment_payment_ok(
  p_course_id text, p_access_scope text, p_paid_amount numeric, p_paid_unit_ids jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course_id
      and (
        c.is_free is true
        or c.price_ugx is null
        or c.price_ugx = 0
        or (
          case when p_access_scope = 'partial_units'
            then p_paid_amount > 0
                 and jsonb_typeof(p_paid_unit_ids) = 'array'
                 and jsonb_array_length(p_paid_unit_ids) >= 1
            else p_paid_amount >= c.price_ugx
          end
        )
      )
  );
$$;

create or replace function private.course_service_id(p_course_id text)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select c.service_id from public.courses c where c.id = p_course_id; $$;

create policy enrolments_insert on public.enrolments for insert
  with check (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or (
      (select private.is_signed_in())
      and private.is_valid_id(course_id)
      and id = (select private.app_uid()) || '_' || course_id
      and user_id = (select private.app_uid())
      and status = 'active'
      and service_id = private.course_service_id(course_id)
      and private.enrolment_payment_ok(course_id, access_scope, paid_amount_ugx, paid_unit_ids)
    )
  );

create policy enrolments_update on public.enrolments for update
  using (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or user_id = (select private.app_uid())
  )
  with check (true); -- learner branch enforced by guard_enrolment_update()

create policy enrolments_delete on public.enrolments for delete
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id));

create or replace function private.guard_enrolment_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  price numeric;
  is_free boolean;
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin() and private.admin_has_education_service(old.service_id) then
    return new;
  end if;

  if old.user_id <> private.app_uid()
     or new.user_id <> old.user_id
     or new.course_id <> old.course_id
     or new.service_id is distinct from old.service_id then
    perform private.deny('Enrolment ownership fields cannot be changed.');
  end if;

  select c.price_ugx, c.is_free into price, is_free from public.courses c where c.id = old.course_id;
  if not found then
    perform private.deny('Course not found.');
  end if;

  if new.status = 'cancelled' then
    if new.access_scope is distinct from old.access_scope
       or new.paid_amount_ugx is distinct from old.paid_amount_ugx
       or new.paid_unit_ids is distinct from old.paid_unit_ids then
      perform private.deny('Payment fields cannot change when cancelling.');
    end if;
    return new;
  elsif new.status = 'active' then
    -- PARITY GAP (S1-12): payment amount is self-declared.
    if is_free is true or price is null or price = 0 then
      return new;
    end if;
    if new.paid_amount_ugx is not null
       and (old.paid_amount_ugx is null or new.paid_amount_ugx >= old.paid_amount_ugx)
       and (new.access_scope is distinct from 'full' or new.paid_amount_ugx >= price) then
      return new;
    end if;
  end if;
  perform private.deny('You do not have permission to change this enrolment.');
  return null;
end;
$$;

create trigger enrolments_guard_update
  before update on public.enrolments
  for each row execute function private.guard_enrolment_update();

-- Progress
-- PARITY GAP (S1-08): any educator can read all progress records.
create policy progress_select on public.progress for select
  using (
    (select private.is_signed_in()) and (select private.is_not_suspended()) and (
      user_id = (select private.app_uid())
      or id like (select private.app_uid()) || '\_%'
      or (select private.is_education_admin())
      or (select private.is_educator())
    )
  );

create policy progress_insert on public.progress for insert
  with check (
    (select private.is_signed_in())
    and (select private.is_not_suspended())
    and user_id = (select private.app_uid())
    and private.is_valid_id(course_id)
    and private.is_valid_id(lesson_id)
    and id = (select private.app_uid()) || '_' || course_id || '_' || lesson_id
    and private.has_active_enrolment(course_id)
  );

create policy progress_update on public.progress for update
  using (
    (select private.is_education_admin())
    or (user_id = (select private.app_uid()) and (select private.is_not_suspended()))
  )
  with check (
    (select private.is_education_admin())
    or (user_id = (select private.app_uid()) and private.has_active_enrolment(course_id))
  );

create trigger progress_guard_identity
  before update on public.progress
  for each row execute function private.guard_immutable_columns('user_id', 'course_id', 'lesson_id');

create policy progress_delete on public.progress for delete
  using ((select private.is_education_admin()));

-- Course interactions
create policy course_interactions_select on public.course_interactions for select
  using (
    (select private.is_signed_in()) and (
      (select private.is_education_admin())
      or student_id = (select private.app_uid())
      or ((select private.is_educator()) and (
            instructor_id = (select private.app_uid())
            or (instructor_email is not null
                and lower(instructor_email) = lower(coalesce((select auth.jwt() ->> 'email'), '')))))
    )
  );

create policy course_interactions_insert on public.course_interactions for insert
  with check (
    (select private.is_signed_in())
    and student_id = (select private.app_uid())
    and char_length(coalesce(course_id, '')) between 1 and 128
    and char_length(coalesce(lesson_id, '')) between 1 and 128
    and type in ('question', 'enquiry', 'praise')
    and thumbs_up is not null
    and message is not null
    and char_length(coalesce(instructor_name, '')) between 1 and 120
    and (
      (select private.is_education_admin())
      or private.educator_has_service(service_id)
      or private.has_active_enrolment(course_id)
    )
  );

create policy course_interactions_update on public.course_interactions for update
  using (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or (private.educator_has_service(service_id) and (
          instructor_id = (select private.app_uid())
          or (instructor_email is not null
              and lower(instructor_email) = lower(coalesce((select auth.jwt() ->> 'email'), '')))))
  )
  with check (true);

create or replace function private.guard_course_interaction_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin() and private.admin_has_education_service(old.service_id) then
    return new;
  end if;
  -- Educator reply path: reply must go to the approval queue; identity frozen.
  if new.reply_approval_status = 'pending_approval'
     and new.status is not distinct from old.status
     and new.student_id = old.student_id
     and new.course_id is not distinct from old.course_id
     and new.lesson_id is not distinct from old.lesson_id then
    return new;
  end if;
  perform private.deny('Replies must be submitted for approval without changing the question.');
  return null;
end;
$$;

create trigger course_interactions_guard_update
  before update on public.course_interactions
  for each row execute function private.guard_course_interaction_update();

create policy course_interactions_delete on public.course_interactions for delete
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id));

-- Course suggestions
create policy course_suggestions_select on public.course_suggestions for select
  using ((select private.is_education_admin()) or educator_id = (select private.app_uid()));

create policy course_suggestions_insert on public.course_suggestions for insert
  with check (
    private.educator_has_service(service_id)
    and educator_id = (select private.app_uid())
    and status = 'pending_approval'
    and char_length(coalesce(course_id, '')) between 1 and 128
    and char_length(coalesce(subject, '')) > 0
    and char_length(coalesce(message, '')) > 0
  );

create policy course_suggestions_update on public.course_suggestions for update
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
  with check (true);

create policy course_suggestions_delete on public.course_suggestions for delete
  using ((select private.is_education_admin()) and private.admin_has_education_service(service_id));

-- Live sessions
create policy live_sessions_select on public.live_sessions for select using (true);

create policy live_sessions_insert on public.live_sessions for insert
  with check (
    private.admin_has_education_service(service_id)
    or (private.educator_has_service(service_id)
        and (created_by = (select private.app_uid()) or instructor_id = (select private.app_uid())))
  );

create policy live_sessions_update on public.live_sessions for update
  using (
    private.admin_has_education_service(service_id)
    or (private.educator_has_service(service_id)
        and (created_by = (select private.app_uid()) or instructor_id = (select private.app_uid())))
  )
  with check (
    private.admin_has_education_service(service_id)
    or private.educator_has_service(service_id)
  );

create trigger live_sessions_guard_identity
  before update on public.live_sessions
  for each row execute function private.guard_immutable_columns('id');

create policy live_sessions_delete on public.live_sessions for delete
  using (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or (private.educator_has_service(service_id)
        and (created_by = (select private.app_uid()) or instructor_id = (select private.app_uid())))
  );

create policy live_session_messages_select on public.live_session_messages for select
  using ((select private.is_signed_in()) and (select private.is_not_suspended()));
create policy live_session_messages_insert on public.live_session_messages for insert
  with check (
    (select private.is_signed_in()) and (select private.is_not_suspended())
    and user_id = (select private.app_uid())
    and type in ('chat', 'question', 'announcement')
    and (type <> 'announcement' or private.is_live_session_host(session_id))
  );
create policy live_session_messages_update on public.live_session_messages for update
  using (private.is_live_session_host(session_id)) with check (true);
create policy live_session_messages_delete on public.live_session_messages for delete
  using (
    private.is_live_session_host(session_id)
    or ((select private.is_not_suspended()) and user_id = (select private.app_uid()))
  );

create policy live_session_participants_select on public.live_session_participants for select
  using ((select private.is_signed_in()) and (select private.is_not_suspended()));
create policy live_session_participants_insert on public.live_session_participants for insert
  with check (
    (select private.is_not_suspended())
    and (user_id = (select private.app_uid()) or private.is_live_session_host(session_id))
  );
create policy live_session_participants_update on public.live_session_participants for update
  using (
    (select private.is_not_suspended())
    and (user_id = (select private.app_uid()) or private.is_live_session_host(session_id))
  )
  with check (true);
create policy live_session_participants_delete on public.live_session_participants for delete
  using (user_id = (select private.app_uid()) or private.is_live_session_host(session_id));

create policy live_session_rtc_peers_all on public.live_session_rtc_peers for all
  using ((select private.is_signed_in())
         and (viewer_id = (select private.app_uid()) or private.is_live_session_host(session_id)))
  with check ((select private.is_signed_in())
         and (viewer_id = (select private.app_uid()) or private.is_live_session_host(session_id)));

-- Certificates
-- Public verification by id goes through get_public_certificate().
create policy certificates_select on public.certificates for select
  using ((select private.is_education_admin()) or user_id = (select private.app_uid()));

-- PARITY GAP (S1-13): learners may issue their own certificate when they
-- declare completed_units_count >= total_units_count.
create or replace function private.has_full_active_enrolment(p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.enrolments e
    where e.id = private.app_uid() || '_' || p_course_id
      and e.status = 'active'
      and (e.access_scope is null or e.access_scope = 'full')
  );
$$;

create policy certificates_insert on public.certificates for insert
  with check (
    (select private.is_signed_in())
    and exists (select 1 from public.courses c where c.id = course_id)
    and (
      private.admin_has_education_service(service_id)
      or (
        user_id = (select private.app_uid())
        and issued_by_uid = (select private.app_uid())
        and status = 'active'
        and issued_by = 'system_completion'
        and service_id = private.course_service_id(course_id)
        and total_units_count >= 1
        and completed_units_count >= total_units_count
        and revoked_at is null and revoked_by_uid is null
        and revoked_by_name is null and revoked_reason is null
        and private.has_full_active_enrolment(course_id)
      )
    )
  );

create policy certificates_update on public.certificates for update
  using (private.admin_has_education_service(service_id))
  with check (private.admin_has_education_service(service_id));

create or replace function private.guard_certificate_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then return new; end if;
  if (to_jsonb(new) - array['status', 'revoked_at', 'revoked_by_uid', 'revoked_by_name', 'revoked_reason',
                            'reinstated_at', 'updated_at', 'approved_score_percent', 'approved_grade_letter',
                            'completed_units_count', 'total_units_count'])
     is distinct from
     (to_jsonb(old) - array['status', 'revoked_at', 'revoked_by_uid', 'revoked_by_name', 'revoked_reason',
                            'reinstated_at', 'updated_at', 'approved_score_percent', 'approved_grade_letter',
                            'completed_units_count', 'total_units_count']) then
    perform private.deny('Only certificate status, revocation and grade summary fields can change.');
  end if;
  return new;
end;
$$;

create trigger certificates_guard_update
  before update on public.certificates
  for each row execute function private.guard_certificate_update();

create policy certificates_delete on public.certificates for delete
  using (private.admin_has_education_service(service_id));

create policy certificate_verifications_select on public.certificate_verifications for select
  using (
    (select private.is_education_admin())
    or exists (select 1 from public.certificates c
               where c.id = cert_id and c.user_id = (select private.app_uid()))
  );
create policy certificate_verifications_insert on public.certificate_verifications for insert
  with check (true); -- anyone (QR scan) may log a verification; FK requires the certificate

-- Transcripts
create policy transcripts_select on public.transcripts for select
  using ((select private.is_education_admin()) or user_id = (select private.app_uid()));

create policy transcripts_insert on public.transcripts for insert
  with check (
    (select private.is_signed_in()) and (
      (select private.is_education_admin())
      or (
        user_id = (select private.app_uid())
        and issued_by_uid = (select private.app_uid())
        and status = 'active'
        and issued_by = 'system_transcript'
        and revoked_at is null and revoked_by_uid is null
        and revoked_by_name is null and revoked_reason is null
        and (
          scope_course_id is null
          or exists (select 1 from public.enrolments e
                     where e.id = (select private.app_uid()) || '_' || scope_course_id
                       and e.status is distinct from 'cancelled')
        )
      )
    )
  );

create policy transcripts_update on public.transcripts for update
  using ((select private.is_education_admin()))
  with check ((select private.is_education_admin()));

create or replace function private.guard_transcript_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then return new; end if;
  if (to_jsonb(new) - array['status', 'revoked_at', 'revoked_by_uid', 'revoked_by_name',
                            'revoked_reason', 'reinstated_at', 'updated_at'])
     is distinct from
     (to_jsonb(old) - array['status', 'revoked_at', 'revoked_by_uid', 'revoked_by_name',
                            'revoked_reason', 'reinstated_at', 'updated_at']) then
    perform private.deny('Only transcript status and revocation fields can change.');
  end if;
  return new;
end;
$$;

create trigger transcripts_guard_update
  before update on public.transcripts
  for each row execute function private.guard_transcript_update();

create policy transcripts_delete on public.transcripts for delete
  using ((select private.is_education_admin()));

create policy transcript_verifications_select on public.transcript_verifications for select
  using (
    (select private.is_education_admin())
    or exists (select 1 from public.transcripts t
               where t.id = transcript_id and t.user_id = (select private.app_uid()))
  );
create policy transcript_verifications_insert on public.transcript_verifications for insert
  with check (true);

-- Public QR / ID verification (Firestore allowed `get` by id to anyone).
create or replace function public.get_public_certificate(p_id text)
returns setof public.certificates
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.certificates c
  where private.is_valid_id(p_id) and (c.id = p_id or c.verification_id = p_id)
  limit 1;
$$;

create or replace function public.get_public_transcript(p_id text)
returns setof public.transcripts
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.transcripts t
  where private.is_valid_id(p_id) and (t.id = p_id or t.verification_id = p_id)
  limit 1;
$$;

grant execute on function public.get_public_certificate(text) to anon, authenticated;
grant execute on function public.get_public_transcript(text) to anon, authenticated;
grant execute on all functions in schema private to anon, authenticated, service_role;
