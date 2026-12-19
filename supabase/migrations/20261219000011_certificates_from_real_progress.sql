-- =====================================================================
-- Certificates are issued from real progress only (closes S1-13)
-- ---------------------------------------------------------------------
-- Before: a learner could create their own certificate by declaring
-- completed_units_count >= total_units_count, with any course title,
-- grade or name they liked.
-- Now, when a learner (not an Education admin) creates a certificate,
-- the database itself:
--   * counts the course's published units and the learner's completed
--     progress for them, and refuses unless every unit is completed;
--   * fills in the course details (title, level, duration, instructor)
--     from the course, and the unit counts it just checked;
--   * works out the score and grade from the learner's graded and
--     approved submissions (or leaves them empty when there are none);
--   * accepts only the learner's own profile name or email as the name
--     on the certificate, and an issue date that is not in the future.
-- Education admins can still issue certificates directly.
-- =====================================================================

create or replace function private.guard_certificate_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.courses;
  total_units integer;
  completed_units integer;
  earned numeric;
  possible numeric;
  pct numeric;
  issued timestamptz;
  profile_name text;
  profile_email text;
  jwt_email text;
  meta jsonb;
  wanted text;
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin() and private.admin_has_education_service(new.service_id) then
    return new;
  end if;

  select * into c from public.courses where id = new.course_id;
  if not found then perform private.deny('Course not found.'); end if;

  if new.user_id is distinct from private.app_uid()
     or new.id is distinct from new.verification_id
     or new.service_id is distinct from c.service_id then
    perform private.deny('This certificate does not match your account and course.');
  end if;

  -- Real completion: every published unit has a completed progress record.
  select count(*) into total_units
  from public.lessons l
  where l.course_id = c.id and l.publication_status is distinct from 'draft';

  select count(distinct l.id) into completed_units
  from public.lessons l
  join public.progress p
    on p.course_id = l.course_id and p.lesson_id = l.id and p.user_id = new.user_id
  where l.course_id = c.id
    and l.publication_status is distinct from 'draft'
    and p.completion_status = 'completed';

  if total_units < 1 or completed_units < total_units then
    perform private.deny('A certificate is issued once every unit of the course is completed.');
  end if;

  -- The name must be the learner's own.
  select btrim(pr.display_name), btrim(pr.email) into profile_name, profile_email
  from public.profiles pr where pr.id::text = new.user_id or pr.app_uid = new.user_id
  limit 1;
  jwt_email := btrim(coalesce(auth.jwt() ->> 'email', ''));
  select u.raw_user_meta_data into meta from auth.users u where u.id = auth.uid();
  wanted := upper(btrim(coalesce(new.recipient_name, '')));
  if wanted = '' or wanted not in (
       upper(coalesce(profile_name, '')), upper(coalesce(profile_email, '')), upper(jwt_email),
       upper(btrim(coalesce(meta ->> 'display_name', ''))),
       upper(btrim(coalesce(meta ->> 'full_name', ''))),
       upper(btrim(coalesce(meta ->> 'name', '')))) then
    perform private.deny('The name on a certificate must be the name or email on your account.');
  end if;

  begin
    issued := new.issued_at::timestamptz;
  exception when others then
    perform private.deny('The certificate issue date is not valid.');
  end;
  if issued > now() + interval '10 minutes' then
    perform private.deny('The certificate issue date cannot be in the future.');
  end if;

  -- Details come from the course and the checks above, not from the browser.
  new.course_title := coalesce(nullif(left(btrim(coalesce(c.title, '')), 200), ''), 'Sportech Course');
  new.category := nullif(left(btrim(coalesce(c.category, '')), 100), '');
  new.subcategory := nullif(left(btrim(coalesce(c.subcategory, '')), 120), '');
  new.sport_id := nullif(left(btrim(coalesce(c.sport_id, '')), 64), '');
  new.level := nullif(left(coalesce(c.level, ''), 40), '');
  new.duration := nullif(left(btrim(coalesce(c.duration, '')), 60), '');
  new.instructor_name := nullif(left(btrim(coalesce(c.instructor_name, '')), 120), '');
  new.instructor_role := nullif(left(btrim(coalesce(c.instructor_role, '')), 120), '');
  new.total_units_count := total_units;
  new.completed_units_count := completed_units;
  new.issued_by := 'system_completion';
  new.issued_by_uid := new.user_id;
  new.status := 'active';

  -- Score and grade from graded, approved submissions (same rule as the app).
  select coalesce(sum(coalesce(s.score, 0)), 0), coalesce(sum(coalesce(s.max_score, 0)), 0)
    into earned, possible
  from public.submissions s
  where s.user_id = new.user_id
    and s.course_id = c.id
    and s.status = 'graded'
    and (s.grade_approval_status is null or s.grade_approval_status = 'approved');

  if possible > 0 then
    pct := greatest(0, least(100, round(earned / possible * 100)));
    new.approved_score_percent := pct;
    new.approved_grade_letter := case
      when pct >= 85 then 'A'
      when pct >= 70 then 'B'
      when pct >= 55 then 'C'
      when pct >= 40 then 'D'
      else 'F'
    end;
  else
    new.approved_score_percent := null;
    new.approved_grade_letter := null;
  end if;

  return new;
end;
$$;

drop trigger if exists certificates_guard_insert on public.certificates;
create trigger certificates_guard_insert
  before insert on public.certificates
  for each row execute function private.guard_certificate_insert();

-- The learner rule no longer trusts the declared counts; the trigger above
-- checks real progress.
drop policy if exists certificates_insert on public.certificates;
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
        and revoked_at is null and revoked_by_uid is null
        and revoked_by_name is null and revoked_reason is null
        and private.has_full_active_enrolment(course_id)
      )
    )
  );
