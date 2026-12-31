-- Certificates of one module, and transcripts only at the end (owner's wish, 31 Dec 2026):
--   * a learner who finished everything in a module may ask for a certificate of that module;
--   * a transcript is for one finished course, together with the certificate of that course.
-- A module certificate is made here, by the database: the name, the date, the number and the result come from the
-- records, never from the browser. The app only asks for it.

alter table public.certificates
  add column module_id text check (module_id is null or module_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  add column module_title text,
  add column module_code text,
  add column module_term text;
alter table public.certificates add constraint certificates_module_named check ((module_id is null) = (module_title is null));
create unique index certificates_one_per_module on public.certificates (user_id, course_id, module_id) where module_id is not null;

-- What is still missing before this learner can have the certificate of the module. Nothing when it is ready.
create or replace function private.module_certificate_problem(p_user_id text, p_course_id text, p_module_id text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts integer;
  done integer;
  filled integer;
  tasks_done boolean;
begin
  if not exists (
    select 1 from public.enrolments e
    where e.user_id = p_user_id and e.course_id = p_course_id and e.status = 'active'
      and (e.access_scope is distinct from 'partial_units' or exists (
        select 1 from public.lessons l
        where l.course_id = p_course_id and l.module_id = p_module_id
          and jsonb_typeof(e.paid_unit_ids) = 'array' and e.paid_unit_ids ? l.id))
  ) then
    return 'You get this certificate when the module is yours: enrol, and pay for it if the course is not free.';
  end if;

  select count(*),
         count(*) filter (where exists (select 1 from public.progress p where p.user_id = p_user_id and p.course_id = l.course_id
                                          and p.lesson_id = l.id and p.completion_status = 'completed')),
         count(*) filter (where private.lesson_has_content(l.course_id, l.id)),
         bool_and(private.unit_assessments_submitted(p_user_id, l.course_id, l.id))
    into parts, done, filled, tasks_done
  from public.lessons l
  where l.course_id = p_course_id and l.module_id = p_module_id and l.publication_status is distinct from 'draft';

  if parts < 1 or filled < parts then return 'The content of this module is not complete yet.'; end if;
  if done < parts then return 'Complete every part of this module first.'; end if;
  if not tasks_done or exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id and m.module_id = p_module_id and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
      and not exists (select 1 from public.submissions s where s.material_id = m.id and s.user_id = p_user_id)
  ) then
    return 'Hand in every task and the module assessment first.';
  end if;
  return null;
end;
$$;

-- The learner asks for the certificate of a module. Asking again gives the same one, with the newest result.
create or replace function public.issue_module_certificate(p_course_id text, p_module_id text)
returns public.certificates
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me text := private.app_uid();
  c public.courses;
  module jsonb;
  cert public.certificates;
  problem text;
  person text;
  parts integer;
  earned numeric;
  possible numeric;
  pct numeric;
  letter text;
  new_id text;
  stamp text;
begin
  if not private.is_signed_in() or not private.is_not_suspended() then
    perform private.deny('Please sign in first.');
  end if;
  select * into c from public.courses where id = p_course_id;
  select m into module from jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
    where m ->> 'id' = p_module_id;
  if module is null then perform private.deny('This module was not found.'); end if;

  select count(*) into parts from public.lessons l
    where l.course_id = p_course_id and l.module_id = p_module_id and l.publication_status is distinct from 'draft';

  -- The result of the marked and approved work of this module.
  select coalesce(sum(coalesce(s.score, 0)), 0), coalesce(sum(coalesce(s.max_score, 0)), 0) into earned, possible
  from public.submissions s
  join public.learning_materials m on m.id = s.material_id and m.course_id = p_course_id
  where s.user_id = me and s.course_id = p_course_id and s.status = 'graded'
    and (s.grade_approval_status is null or s.grade_approval_status = 'approved')
    and (m.module_id = p_module_id
         or exists (select 1 from public.lessons l where l.course_id = p_course_id and l.id = m.lesson_id and l.module_id = p_module_id));
  if possible > 0 then
    pct := greatest(0, least(100, round(earned / possible * 100)));
    letter := private.grade_letter_for(pct);
  end if;

  select * into cert from public.certificates x where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id;
  if found then
    if cert.status = 'active' and pct is not null and cert.approved_score_percent is distinct from pct then
      update public.certificates set approved_score_percent = pct, approved_grade_letter = letter, updated_at = now()
        where id = cert.id returning * into cert;
    end if;
    return cert;
  end if;

  problem := private.module_certificate_problem(me, p_course_id, p_module_id);
  if problem is not null then perform private.deny(problem); end if;

  select nullif(btrim(coalesce(p.display_name, '')), '') into person from public.profiles p where p.app_uid = me or p.id::text = me limit 1;
  if person is null then perform private.deny('Add your name in Profile and settings first. It stands on the certificate.'); end if;

  -- The number is random: it says nothing about the learner and cannot be guessed.
  new_id := 'SPT-' || case c.service_id when 'code-academy' then 'COD' when 'athlete-education' then 'ATH' when 'coach-education' then 'CCH'
      when 'referees-academy' then 'REF' else 'EDU' end
    || '-M' || upper(substr(md5(gen_random_uuid()::text), 1, 7))
    || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 21, 12));
  stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');

  insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title, service_id, category, subcategory,
    sport_id, level, instructor_name, instructor_role, completed_units_count, total_units_count, approved_score_percent, approved_grade_letter,
    status, issued_at, issued_by, issued_by_uid, security_fingerprint, updated_at, module_id, module_title, module_code, module_term)
  values (new_id, new_id, me, left(person, 120), c.id, coalesce(nullif(left(btrim(coalesce(c.title, '')), 200), ''), 'Sportech Course'), c.service_id,
    nullif(left(btrim(coalesce(c.category, '')), 100), ''), nullif(left(btrim(coalesce(c.subcategory, '')), 120), ''),
    nullif(left(btrim(coalesce(c.sport_id, '')), 64), ''), nullif(left(coalesce(c.level, ''), 40), ''),
    nullif(left(btrim(coalesce(c.instructor_name, '')), 120), ''), nullif(left(btrim(coalesce(c.instructor_role, '')), 120), ''),
    parts, parts, pct, letter, 'active', stamp, 'system_completion', me,
    upper(substr(encode(sha256(convert_to(concat_ws('|', new_id, me, c.id, p_module_id, person, stamp), 'UTF8')), 'hex'), 1, 32)), now(),
    p_module_id, left(btrim(module ->> 'title'), 200), nullif(left(btrim(coalesce(module ->> 'code', '')), 60), ''),
    nullif(concat_ws(', ', nullif(btrim(coalesce(module ->> 'year', '')), ''), nullif(btrim(coalesce(module ->> 'semester', '')), '')), ''))
  on conflict (user_id, course_id, module_id) where module_id is not null do nothing
  returning * into cert;
  if not found then
    select * into cert from public.certificates x where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id;
  end if;
  return cert;
end;
$$;

-- Nobody writes a module certificate by hand, not even an administrator. Revoking one works as for every certificate.
drop policy if exists certificates_insert on public.certificates;
create policy certificates_insert on public.certificates for insert
  with check (
    module_id is null
    and (select private.is_signed_in())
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

-- A transcript: one course, finished, and with its certificate.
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
    if jsonb_array_length(new.courses) <> 1 or new.scope_course_id is null
       or new.courses -> 0 ->> 'courseId' is distinct from new.scope_course_id then
      perform private.deny('A transcript is for one course.');
    end if;
  end if;
  if new.transcript_type is distinct from 'full' or not exists (
    select 1 from public.certificates c
    where c.user_id = new.user_id and c.course_id = new.scope_course_id and c.module_id is null and c.status = 'active') then
    perform private.deny('A transcript comes at the end of the course, together with the certificate of the course.');
  end if;
  return new;
end;
$$;

do $do$
declare
  d text;
  a text;
begin
  -- A module certificate was checked by the function above.
  d := pg_get_functiondef('private.guard_certificate_insert()'::regprocedure);
  a := E'  if private.is_trusted_backend() then return new; end if;\n';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'guard_certificate_insert is not as expected'; end if;
  execute replace(d, a, a || E'  if new.module_id is not null then return new; end if;\n');

  -- A course can have more than 60 parts: the ICT diploma has 118.
  d := pg_get_functiondef('private.guard_transcript_insert()'::regprocedure);
  a := 'jsonb_array_length(course_entry -> ''units'') > 60 then';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'guard_transcript_insert is not as expected'; end if;
  execute replace(d, a, 'jsonb_array_length(course_entry -> ''units'') > 400 then');
end $do$;

revoke all on function private.module_certificate_problem(text, text, text) from public;
revoke all on function public.issue_module_certificate(text, text) from public, anon;
grant execute on function public.issue_module_certificate(text, text) to authenticated;
