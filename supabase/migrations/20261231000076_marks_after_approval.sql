-- A learner reads the marks of an educator only after an administrator approved them. Until now only the screens hid them.
-- The learner's own row is not readable while its marks wait; my_waiting_submissions gives the same row without the marks.

drop policy if exists submissions_select on public.submissions;
create policy submissions_select on public.submissions for select
  using (
    (select private.is_not_suspended()) and (
      (user_id = (select private.app_uid()) and (grade_approval_status is null or grade_approval_status = 'approved'))
      or (select private.is_education_admin())
      or private.educator_has_service(service_id)
    )
  );

create or replace function public.my_waiting_submissions()
returns setof public.submissions language sql stable security definer set search_path = '' as $$
  select (jsonb_populate_record(s, '{"score":null,"percentage":null,"grade_letter":null,"feedback":null,"marking":null,"graded_by":null,"graded_by_name":null,"graded_at":null,
    "grade_review_notes":null,"grade_reviewed_by_id":null,"grade_reviewed_by_name":null,"grade_reviewed_at":null}'::jsonb)).*
  from public.submissions s
  where s.user_id = private.app_uid() and s.grade_approval_status is not null and s.grade_approval_status <> 'approved' and private.is_not_suspended()
$$;
revoke all on function public.my_waiting_submissions() from public, anon;
grant execute on function public.my_waiting_submissions() to authenticated;
