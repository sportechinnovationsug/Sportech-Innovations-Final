-- =====================================================================
-- Task 10.7: a course marked "draft" is really hidden.
--
-- Until now the pages left drafts out of some lists only: with the link, everyone could open a
-- draft course, send a request for it and, if it was free, read its lessons.
-- From now on a draft is seen only by administrators and educators of its academy, and by
-- learners who are already in it. Nobody new can join it.

-- Is the current user already in this course? A cancelled place counts only if it was paid.
create or replace function private.is_in_course(p_course_id text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.enrolments e
    where e.user_id = private.app_uid() and e.course_id = p_course_id
      and (e.status is distinct from 'cancelled' or coalesce(e.paid_amount_ugx, 0) > 0));
$$;
revoke all on function private.is_in_course(text) from public;
grant execute on function private.is_in_course(text) to anon, authenticated, service_role;

create or replace function private.course_open(p_course_id text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.courses c where c.id = p_course_id and c.publication_status is distinct from 'draft')
      or private.is_course_staff(p_course_id)
      or (p_course_id is not null and private.is_in_course(p_course_id));
$$;
revoke all on function private.course_open(text) from public;
grant execute on function private.course_open(text) to anon, authenticated, service_role;

-- The row's own columns are used, so that an administrator can also save a new draft.
drop policy courses_select on public.courses;
create policy courses_select on public.courses for select
  using (
    publication_status is distinct from 'draft'
    or ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or private.educator_has_service(service_id)
    or private.is_in_course(id)
  );

create or replace function private.can_read_course_content(p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.course_open(p_course_id) and (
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

create or replace function public.get_course_lessons(p_course_id text)
returns setof public.lessons
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.lessons;
  staff boolean := private.is_course_staff(p_course_id);
begin
  if not staff and not private.course_open(p_course_id) then return; end if;
  for r in
    select * from public.lessons l
    where l.course_id = p_course_id
      and (staff or l.publication_status is distinct from 'draft')
    order by l.sort_order nulls last, l.id
  loop
    if not staff and not private.can_read_course_content(p_course_id, r.id) then
      r.content := '';
      r.reading_material := null;
      r.topics := private.mask_lesson_list(r.topics, true);
      r.videos := private.mask_lesson_list(r.videos, false);
      r.resources := private.mask_lesson_list(r.resources, false);
      r.links := private.mask_lesson_list(r.links, false);
      r.books := private.mask_lesson_list(r.books, false);
      r.exercises := private.mask_lesson_list(r.exercises, false);
      r.quiz_questions := private.mask_lesson_list(r.quiz_questions, false);
    end if;
    return next r;
  end loop;
end;
$$;

create or replace function private.enrolment_self_insert_ok(
  p_course_id text, p_status text, p_access_scope text,
  p_paid_amount_ugx numeric, p_paid_amount_usd numeric, p_paid_percentage numeric, p_paid_unit_ids jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.courses c where c.id = p_course_id and c.publication_status is distinct from 'draft')
    and case
      when private.course_is_free(p_course_id) then
        p_status = 'active'
        and coalesce(p_paid_amount_ugx, 0) = 0
        and coalesce(p_paid_amount_usd, 0) = 0
      else
        p_status = 'pending_payment'
        and p_access_scope is null
        and private.enrolment_has_no_payment(p_paid_amount_ugx, p_paid_amount_usd, p_paid_percentage, p_paid_unit_ids)
    end;
$$;

create or replace function private.guard_enrolment_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  free_course boolean;
  payment_unchanged boolean;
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

  if not exists (select 1 from public.courses c where c.id = old.course_id) then
    perform private.deny('Course not found.');
  end if;
  -- A hidden course takes nobody back, unless Sportech already confirmed a payment.
  if old.status = 'cancelled' and new.status is distinct from 'cancelled'
     and coalesce(old.paid_amount_ugx, 0) = 0
     and exists (select 1 from public.courses c where c.id = old.course_id and c.publication_status = 'draft') then
    perform private.deny('This course is not open at the moment.');
  end if;
  free_course := private.course_is_free(old.course_id);

  payment_unchanged :=
    new.access_scope is not distinct from old.access_scope
    and new.paid_amount_ugx is not distinct from old.paid_amount_ugx
    and new.paid_amount_usd is not distinct from old.paid_amount_usd
    and new.paid_percentage is not distinct from old.paid_percentage
    and new.paid_unit_ids is not distinct from old.paid_unit_ids;

  if free_course then
    -- Free course: the learner may enrol, re-enrol or cancel, but never
    -- record a payment.
    if new.status in ('active', 'cancelled')
       and coalesce(new.paid_amount_ugx, 0) = 0
       and coalesce(new.paid_amount_usd, 0) = 0 then
      return new;
    end if;
    perform private.deny('You do not have permission to change this enrolment.');
  end if;

  -- Paid course: payment fields are set only by an Education admin.
  if not payment_unchanged then
    perform private.deny('Only an Education admin can record a payment for this course.');
  end if;

  if new.status = 'cancelled'
     or new.status = 'pending_payment'
     or (new.status = 'active' and old.status = 'active') then
    -- cancel, (re)send a request, or add a request while already enrolled
    return new;
  end if;
  if new.status = 'active' and old.status = 'cancelled'
     and coalesce(old.paid_amount_ugx, 0) > 0 then
    -- re-activate an enrolment whose payment an admin already confirmed
    return new;
  end if;

  perform private.deny('This course unlocks once an Education admin confirms your payment.');
  return null;
end;
$$;
