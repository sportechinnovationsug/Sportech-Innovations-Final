-- =====================================================================
-- 7-day free trial on selected paid courses (task 4.5b)
-- ---------------------------------------------------------------------
-- * An Education admin ticks "Included in the 7-day free trial" on a
--   paid course (courses.included_in_trial).
-- * For 7 days after their account was created (auth.users.created_at,
--   which no user can change), a learner who has sent an enrolment
--   request for such a course can study it as if enrolled: read lessons
--   and materials, save progress, submit work.
-- * On day 8 access ends by itself; progress and submissions are kept.
--   "Mark as paid" by an admin unlocks the course for good, as before.
-- * Certificates and transcripts still need a paid (active) enrolment.
-- * The old profile fields trial_started_at / trial_ends_at are written
--   by the browser and are not trusted for anything.
-- =====================================================================

alter table public.courses
  add column if not exists included_in_trial boolean not null default false;

-- When does the signed-in user's free trial end? (null when signed out)
create or replace function private.free_trial_ends_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select u.created_at + interval '7 days'
  from auth.users u
  where u.id = auth.uid();
$$;

create or replace function private.in_free_trial()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.free_trial_ends_at() > now(), false);
$$;

-- Is this paid course open to the caller through the free trial?
-- Needs: course ticked for the trial, caller still in the trial, and an
-- enrolment request (not cancelled) for the course.
create or replace function private.trial_course_open(p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_course_id is not null
    and private.in_free_trial()
    and exists (
      select 1 from public.courses c
      where c.id = p_course_id and c.included_in_trial is true
    )
    and exists (
      select 1 from public.enrolments e
      where e.id = private.app_uid() || '_' || p_course_id
        and e.status in ('pending_payment', 'active')
    );
$$;

-- Enrolled, or studying through the free trial. Used by the progress,
-- submissions and interactions rules. Certificates keep using
-- private.has_full_active_enrolment (paid only).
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
  ) or private.trial_course_open(p_course_id);
$$;

create or replace function private.can_read_course_content(p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_course_id is not null and (
    private.course_is_free(p_course_id)
    or private.trial_course_open(p_course_id)
    or exists (
      select 1 from public.enrolments e
      where e.user_id = private.app_uid()
        and e.course_id = p_course_id
        and e.status = 'active'
        and (
          e.access_scope is distinct from 'partial_units'
          or p_lesson_id is null
          or (jsonb_typeof(e.paid_unit_ids) = 'array' and e.paid_unit_ids ? p_lesson_id)
        )
    )
  );
$$;

-- What the app needs to show the trial: when it ends and which courses
-- it covers. Returns no courses once the trial is over.
create or replace function public.my_free_trial()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'endsAt', private.free_trial_ends_at(),
    'active', private.in_free_trial(),
    'courseIds', case when private.in_free_trial() then coalesce((
      select jsonb_agg(c.id order by c.id)
      from public.courses c
      where c.included_in_trial is true
        and not private.course_is_free(c.id)
    ), '[]'::jsonb) else '[]'::jsonb end
  );
$$;

revoke all on function public.my_free_trial() from public, anon;
grant execute on function public.my_free_trial() to authenticated;

-- Transcripts list paid courses only: a course studied through the trial
-- (enrolment still awaiting payment) cannot appear on a transcript.
create or replace function private.guard_transcript_paid_courses()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  course_entry jsonb;
begin
  if private.is_trusted_backend() or private.is_education_admin() then
    return new;
  end if;
  if jsonb_typeof(new.courses) = 'array' then
    for course_entry in select value from jsonb_array_elements(new.courses) loop
      if not private.course_is_free(course_entry ->> 'courseId')
         and not exists (
           select 1 from public.enrolments e
           where e.user_id = new.user_id
             and e.course_id = course_entry ->> 'courseId'
             and e.status = 'active') then
        perform private.deny('Transcripts are issued once the course is paid.');
      end if;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists transcripts_a_guard_paid_courses on public.transcripts;
create trigger transcripts_a_guard_paid_courses
  before insert on public.transcripts
  for each row execute function private.guard_transcript_paid_courses();
