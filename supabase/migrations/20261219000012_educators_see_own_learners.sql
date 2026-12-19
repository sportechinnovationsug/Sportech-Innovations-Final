-- =====================================================================
-- Educators see only the learners of their own academies (closes S1-08)
-- ---------------------------------------------------------------------
-- Before: any educator could read
--   * every learner profile on the site (including Shop customers'
--     phone numbers and delivery addresses),
--   * every learner's unit progress in every academy,
--   * every learner's uploaded submission files.
-- Now an educator sees a learner only when that learner is enrolled in a
-- course of an academy the educator is assigned to, and sees progress and
-- submission files only for courses of those academies. Education admins
-- and the learners themselves keep their current access.
-- (Enrolments and submission records were already limited by academy.)
-- =====================================================================

-- Is this learner enrolled in a course of one of the educator's academies?
create or replace function private.educator_can_see_learner(p_user_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null
    and private.is_educator()
    and exists (
      select 1 from public.enrolments e
      where e.user_id = p_user_id
        and private.educator_has_service(e.service_id)
    );
$$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (
    id = (select auth.uid())
    or (select private.is_education_admin())
    or (role = 'learner' and private.educator_can_see_learner(app_uid))
  );

drop policy if exists progress_select on public.progress;
create policy progress_select on public.progress for select
  using (
    (select private.is_signed_in()) and (select private.is_not_suspended()) and (
      user_id = (select private.app_uid())
      or id like (select private.app_uid()) || '\_%'
      or (select private.is_education_admin())
      or private.educator_has_service(private.course_service_id(course_id))
    )
  );

-- submissions/<course_id>/<app_uid>/<file>
drop policy if exists "submissions read" on storage.objects;
create policy "submissions read" on storage.objects for select
  using (bucket_id = 'submissions' and (
    (storage.foldername(name))[2] = (select private.app_uid())
    or (select private.is_education_admin())
    or private.educator_has_service(private.course_service_id((storage.foldername(name))[1]))
  ));
