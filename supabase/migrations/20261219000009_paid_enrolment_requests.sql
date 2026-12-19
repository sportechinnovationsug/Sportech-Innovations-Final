-- =====================================================================
-- Paid course enrolment needs a confirmed payment (closes S1-12)
-- ---------------------------------------------------------------------
-- Before: a learner unlocked a paid course by writing the price into
-- paid_amount_ugx themselves; no money was ever checked.
-- Now:
--   * free courses: a learner still enrols straight away (status 'active');
--   * paid courses: a learner can only send a request (status
--     'pending_payment', nothing paid, nothing unlocked). The request
--     details live in payment_orders.
--   * an Education admin of that academy confirms the payment ("Mark as
--     paid") and that is what unlocks the course. A real payment provider
--     with server-side verification replaces this step in Phase 8.
-- Learners can never set or raise the paid amount, paid units or access
-- scope of a paid course, and cannot turn a request into access.
-- =====================================================================

create or replace function private.course_is_free(p_course_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course_id
      and (c.is_free is true or c.price_ugx is null or c.price_ugx = 0)
  );
$$;

-- Nothing paid and nothing unlocked by payment.
create or replace function private.enrolment_has_no_payment(
  p_paid_amount_ugx numeric, p_paid_amount_usd numeric, p_paid_percentage numeric, p_paid_unit_ids jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_paid_amount_ugx, 0) = 0
    and coalesce(p_paid_amount_usd, 0) = 0
    and coalesce(p_paid_percentage, 0) = 0
    and (p_paid_unit_ids is null
         or (jsonb_typeof(p_paid_unit_ids) = 'array' and jsonb_array_length(p_paid_unit_ids) = 0));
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
  select exists (select 1 from public.courses c where c.id = p_course_id)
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

drop policy if exists enrolments_insert on public.enrolments;
create policy enrolments_insert on public.enrolments for insert
  with check (
    ((select private.is_education_admin()) and private.admin_has_education_service(service_id))
    or (
      (select private.is_signed_in())
      and private.is_valid_id(course_id)
      and id = (select private.app_uid()) || '_' || course_id
      and user_id = (select private.app_uid())
      and service_id = private.course_service_id(course_id)
      and private.enrolment_self_insert_ok(
        course_id, status, access_scope, paid_amount_ugx, paid_amount_usd, paid_percentage, paid_unit_ids)
    )
  );

-- The old self-declared payment check is no longer used.
drop function if exists private.enrolment_payment_ok(text, text, numeric, jsonb);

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
