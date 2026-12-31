-- Certificates and transcripts made only by the database (owner's wish, 31 Dec 2026):
--   * the app asks, and the database makes the document from its own records, with the date of that moment and a random number;
--   * the marks of a whole-module assessment count: the result of a course is the average of its modules;
--   * the public check tells only what is needed. The marks show when the learner allows it;
--   * the people who sign are kept here, with their signatures.

-- ---------------------------------------------------------------------
-- Who signs
-- ---------------------------------------------------------------------
-- A change makes a new row, so an earlier document keeps the person who signed it.
create table public.certificate_signers (
  id uuid primary key default gen_random_uuid(),
  slot smallint not null check (slot in (1, 2)),
  full_name text not null check (char_length(btrim(full_name)) between 3 and 60),
  job_title text not null check (char_length(btrim(job_title)) between 2 and 60),
  signature text not null check (signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and char_length(signature) <= 200000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by text
);
create unique index certificate_signers_one_active on public.certificate_signers (slot) where is_active;
alter table public.certificate_signers enable row level security;
-- A signature is not public: only the admins of all academies read the table. Learners get those on their own documents below.
create policy certificate_signers_select on public.certificate_signers for select to authenticated
  using ((select private.admin_has_all_education_services()));
revoke all on public.certificate_signers from anon, authenticated;
grant select on public.certificate_signers to authenticated;
grant all on public.certificate_signers to service_role;

alter table public.certificates add column signer_ids uuid[] not null default '{}', add column show_marks boolean not null default false;
alter table public.transcripts add column signer_ids uuid[] not null default '{}', add column show_marks boolean not null default false;
create unique index certificates_one_per_course on public.certificates (user_id, course_id) where module_id is null;
create unique index transcripts_one_per_course on public.transcripts (user_id, scope_course_id);

create or replace function public.save_certificate_signer(p_slot integer, p_full_name text, p_job_title text, p_signature text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not private.is_signed_in() or not private.admin_has_all_education_services() then
    perform private.deny('Only an administrator of all academies can change who signs.');
  end if;
  update public.certificate_signers set is_active = false where slot = p_slot and is_active;
  insert into public.certificate_signers (slot, full_name, job_title, signature, created_by)
    values (p_slot, btrim(p_full_name), btrim(p_job_title), p_signature, private.app_uid()) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.remove_certificate_signer(p_slot integer)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_signed_in() or not private.admin_has_all_education_services() then
    perform private.deny('Only an administrator of all academies can change who signs.');
  end if;
  update public.certificate_signers set is_active = false where slot = p_slot and is_active;
end;
$$;

-- The signatures on one document, for its owner and for the administrators.
create or replace function public.document_signers(p_id text)
returns table (slot smallint, full_name text, job_title text, signature text)
language sql stable security definer set search_path = ''
as $$
  select s.slot, s.full_name, s.job_title, s.signature
  from (
    select c.user_id, c.signer_ids from public.certificates c where c.id = p_id
    union all
    select t.user_id, t.signer_ids from public.transcripts t where t.id = p_id
  ) d
  join public.certificate_signers s on s.id = any (d.signer_ids)
  where private.is_signed_in() and (d.user_id = private.app_uid() or private.is_education_admin())
  order by s.slot;
$$;

create or replace function private.active_signer_ids()
returns uuid[]
language sql stable security definer set search_path = ''
as $$ select coalesce(array_agg(s.id order by s.slot), '{}') from public.certificate_signers s where s.is_active $$;

-- ---------------------------------------------------------------------
-- The results of a learner in a course
-- ---------------------------------------------------------------------
-- The marked and approved work of one module: that of its parts and of the whole module.
create or replace function private.module_percent(p_user_id text, p_course_id text, p_module_id text)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select case when sum(s.max_score) > 0 then greatest(0, least(100, round(sum(coalesce(s.score, 0)) / sum(s.max_score) * 100))) end
  from public.submissions s
  join public.learning_materials m on m.id = s.material_id and m.course_id = p_course_id
  where s.user_id = p_user_id and s.course_id = p_course_id and s.status = 'graded' and s.max_score > 0
    and (s.grade_approval_status is null or s.grade_approval_status = 'approved')
    and (m.module_id = p_module_id
         or exists (select 1 from public.lessons l where l.course_id = p_course_id and l.id = m.lesson_id and l.module_id = p_module_id));
$$;

-- One line for each module, in the order of the course. A part that stands in no module has a line of its own.
create or replace function private.course_results(p_user_id text, p_course_id text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with modules as (
    select m.v ->> 'id' as id, m.v, row_number() over (
      order by coalesce(substring(m.v ->> 'year' from '\d+')::int, 99), m.v ->> 'year',
               coalesce(substring(m.v ->> 'semester' from '\d+')::int, 99), m.v ->> 'semester', m.ord) as n
    from public.courses c,
         jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) with ordinality m(v, ord)
    where c.id = p_course_id
  ), parts as (
    select l.id, l.title, l.year, l.semester, m.id as module_id,
           row_number() over (partition by m.id order by l.sort_order nulls last, l.id) as n,
           private.real_unit_score(p_user_id, p_course_id, l.id) as pct
    from public.lessons l left join modules m on m.id = l.module_id
    where l.course_id = p_course_id and l.publication_status is distinct from 'draft'
  ), lines as (
    select 0 as grp, m.n, m.v ->> 'title' as title, nullif(btrim(coalesce(m.v ->> 'code', '')), '') as code,
           concat_ws(', ', nullif(btrim(coalesce(m.v ->> 'year', '')), ''), nullif(btrim(coalesce(m.v ->> 'semester', '')), '')) as term,
           private.module_percent(p_user_id, p_course_id, m.id) as pct,
           case when (m.v ->> 'direct') = 'true' then '[]'::jsonb else (
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('number', m.n || '.' || p.n, 'title', p.title, 'percent', p.pct)) order by p.n)
             from parts p where p.module_id = m.id) end as parts
    from modules m where exists (select 1 from parts p where p.module_id = m.id)
    union all
    select 1, p.n, p.title, null, concat_ws(', ', nullif(btrim(coalesce(p.year, '')), ''), nullif(btrim(coalesce(p.semester, '')), '')), p.pct, '[]'::jsonb
    from parts p where p.module_id is null
  ), numbered as (
    select l.*, case when grp = 0 then l.n else l.n + (select count(*) from modules) end as number from lines l
  )
  select jsonb_build_object(
    'modules', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('number', number::text, 'title', title, 'code', code, 'term', nullif(term, ''),
      'percent', pct, 'letter', coalesce(private.grade_letter_for(pct), 'P'), 'gradePoint', private.grade_point_for(pct), 'parts', parts)) order by grp, n), '[]'::jsonb),
    'marked', count(pct), 'percent', round(avg(pct)), 'gpa', round(avg(private.grade_point_for(pct)), 2))
  from numbered;
$$;

-- What is still missing before this learner can have the certificate of the course. Nothing when it is ready.
create or replace function private.course_certificate_problem(p_user_id text, p_course_id text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts integer; done integer; filled integer; tasks_done boolean;
begin
  if not exists (select 1 from public.enrolments e where e.user_id = p_user_id and e.course_id = p_course_id
                   and e.status = 'active' and (e.access_scope is null or e.access_scope = 'full')) then
    return 'You get this certificate when the whole course is yours: enrol, and pay for it if the course is not free.';
  end if;
  select count(*),
         count(*) filter (where exists (select 1 from public.progress p where p.user_id = p_user_id and p.course_id = l.course_id
                                          and p.lesson_id = l.id and p.completion_status = 'completed')),
         count(*) filter (where private.lesson_has_content(l.course_id, l.id)),
         bool_and(private.unit_assessments_submitted(p_user_id, l.course_id, l.id))
    into parts, done, filled, tasks_done
  from public.lessons l where l.course_id = p_course_id and l.publication_status is distinct from 'draft';
  if parts < 1 or filled < parts then return 'The content of this course is not complete yet.'; end if;
  if done < parts then return 'Complete every part of the course first.'; end if;
  if not tasks_done or not private.module_assessments_submitted(p_user_id, p_course_id) then
    return 'Hand in every task and every module assessment first.';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Making the documents
-- ---------------------------------------------------------------------
create or replace function private.document_owner_name(p_user_id text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  person text;
begin
  select nullif(btrim(coalesce(p.display_name, '')), '') into person from public.profiles p where p.app_uid = p_user_id or p.id::text = p_user_id limit 1;
  if person is null then perform private.deny('Add your name in Profile and settings first. It stands on the document.'); end if;
  return left(person, 120);
end;
$$;

-- The number is random: it says nothing about the learner and cannot be guessed.
create or replace function private.document_number(p_prefix text)
returns text
language sql volatile set search_path = ''
as $$
  select p_prefix || upper(substr(md5(gen_random_uuid()::text), 1, 7)) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 21, 12));
$$;

create or replace function private.academy_code(p_service text)
returns text
language sql immutable set search_path = ''
as $$ select case p_service when 'code-academy' then 'COD' when 'athlete-education' then 'ATH' when 'coach-education' then 'CCH' when 'referees-academy' then 'REF' else 'EDU' end $$;

-- The certificate of a course, or of one of its modules. Asking again gives the same one, with the newest result.
create or replace function private.make_certificate(p_course_id text, p_module_id text)
returns public.certificates
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me text := private.app_uid();
  c public.courses;
  module jsonb;
  cert public.certificates;
  problem text;
  person text;
  parts integer;
  pct numeric;
  new_id text;
  stamp text;
begin
  if not private.is_signed_in() or not private.is_not_suspended() then perform private.deny('Please sign in first.'); end if;
  select * into c from public.courses where id = p_course_id;
  if not found then perform private.deny('This course was not found.'); end if;
  if p_module_id is not null then
    select m into module from jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
      where m ->> 'id' = p_module_id;
    if module is null then perform private.deny('This module was not found.'); end if;
    pct := private.module_percent(me, p_course_id, p_module_id);
  else
    pct := (private.course_results(me, p_course_id) ->> 'percent')::numeric;
  end if;

  select * into cert from public.certificates x where x.user_id = me and x.course_id = p_course_id and x.module_id is not distinct from p_module_id;
  if found then
    if cert.status = 'active' and ((pct is not null and cert.approved_score_percent is distinct from pct)
                                   or (cert.signer_ids = '{}' and private.active_signer_ids() <> '{}')) then
      update public.certificates set approved_score_percent = coalesce(pct, approved_score_percent),
          approved_grade_letter = coalesce(private.grade_letter_for(pct), approved_grade_letter),
          signer_ids = case when signer_ids = '{}' then private.active_signer_ids() else signer_ids end, updated_at = now()
        where id = cert.id returning * into cert;
    end if;
    return cert;
  end if;

  problem := case when p_module_id is null then private.course_certificate_problem(me, p_course_id)
                  else private.module_certificate_problem(me, p_course_id, p_module_id) end;
  if problem is not null then perform private.deny(problem); end if;
  person := private.document_owner_name(me);
  select count(*) into parts from public.lessons l
    where l.course_id = p_course_id and (p_module_id is null or l.module_id = p_module_id) and l.publication_status is distinct from 'draft';

  new_id := private.document_number('SPT-' || private.academy_code(c.service_id) || case when p_module_id is null then '-C' else '-M' end);
  stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  insert into public.certificates (id, verification_id, user_id, recipient_name, course_id, course_title, service_id, category, subcategory,
    sport_id, level, duration, instructor_name, instructor_role, completed_units_count, total_units_count, approved_score_percent, approved_grade_letter,
    status, issued_at, issued_by, issued_by_uid, security_fingerprint, updated_at, module_id, module_title, module_code, module_term, signer_ids)
  values (new_id, new_id, me, person, c.id, coalesce(nullif(left(btrim(coalesce(c.title, '')), 200), ''), 'Sportech Course'), c.service_id,
    nullif(left(btrim(coalesce(c.category, '')), 100), ''), nullif(left(btrim(coalesce(c.subcategory, '')), 120), ''),
    nullif(left(btrim(coalesce(c.sport_id, '')), 64), ''), nullif(left(coalesce(c.level, ''), 40), ''),
    case when p_module_id is null then nullif(left(btrim(coalesce(c.duration, '')), 60), '') end,
    nullif(left(btrim(coalesce(c.instructor_name, '')), 120), ''), nullif(left(btrim(coalesce(c.instructor_role, '')), 120), ''),
    parts, parts, pct, private.grade_letter_for(pct), 'active', stamp, 'system_completion', me,
    upper(substr(encode(sha256(convert_to(concat_ws('|', new_id, me, c.id, p_module_id, person, stamp), 'UTF8')), 'hex'), 1, 32)), now(),
    p_module_id, left(btrim(module ->> 'title'), 200), nullif(left(btrim(coalesce(module ->> 'code', '')), 60), ''),
    nullif(concat_ws(', ', nullif(btrim(coalesce(module ->> 'year', '')), ''), nullif(btrim(coalesce(module ->> 'semester', '')), '')), ''),
    private.active_signer_ids())
  on conflict do nothing
  returning * into cert;
  if not found then
    select * into cert from public.certificates x where x.user_id = me and x.course_id = p_course_id and x.module_id is not distinct from p_module_id;
  end if;
  return cert;
end;
$$;

create or replace function public.issue_module_certificate(p_course_id text, p_module_id text)
returns public.certificates
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_module_id is null then perform private.deny('This module was not found.'); end if;
  return private.make_certificate(p_course_id, p_module_id);
end;
$$;

create or replace function public.issue_course_certificate(p_course_id text)
returns public.certificates
language sql volatile security definer set search_path = ''
as $$ select private.make_certificate(p_course_id, null) $$;

-- The transcript of a finished course. It comes together with the certificate of that course.
create or replace function public.issue_transcript(p_course_id text)
returns public.transcripts
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me text := private.app_uid();
  cert public.certificates;
  tr public.transcripts;
  r jsonb;
  pct numeric;
  gpa numeric;
  entry jsonb;
  new_id text;
  stamp text;
begin
  cert := private.make_certificate(p_course_id, null);
  if cert.status <> 'active' then perform private.deny('The certificate of this course was cancelled, so there is no transcript. Please contact us.'); end if;

  r := private.course_results(me, p_course_id);
  pct := (r ->> 'percent')::numeric;
  gpa := (r ->> 'gpa')::numeric;
  entry := jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('courseId', p_course_id, 'courseTitle', cert.course_title, 'serviceId', cert.service_id,
    'category', cert.category, 'completedUnits', cert.completed_units_count, 'totalUnits', cert.total_units_count, 'completionPercent', 100,
    'gradedUnitsCount', (r ->> 'marked')::int, 'courseAveragePercent', pct, 'courseGradeLetter', coalesce(private.grade_letter_for(pct), 'P'), 'courseGpa', gpa,
    'courseStanding', private.standing_for(gpa), 'units', '[]'::jsonb, 'modules', r -> 'modules')));

  select * into tr from public.transcripts x where x.user_id = me and x.scope_course_id = p_course_id;
  if found then
    if tr.status = 'active' and (tr.courses is distinct from entry or (tr.signer_ids = '{}' and private.active_signer_ids() <> '{}')) then
      update public.transcripts set courses = entry, graded_units_count = (r ->> 'marked')::int, overall_average_percent = pct,
          overall_grade_letter = coalesce(private.grade_letter_for(pct), 'P'), cgpa = gpa, academic_standing = private.standing_for(gpa),
          signer_ids = case when signer_ids = '{}' then private.active_signer_ids() else signer_ids end, updated_at = now()
        where id = tr.id returning * into tr;
    end if;
    return tr;
  end if;

  new_id := private.document_number('SPT-TRN-FUL-');
  stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  insert into public.transcripts (id, verification_id, user_id, student_name, transcript_type, scope_course_id, scope_label, courses, total_courses_count,
    completed_units_total, total_units_across_scope, graded_units_count, overall_average_percent, overall_grade_letter, cgpa, gpa_scale, academic_standing,
    status, issued_at, issued_by, issued_by_uid, security_fingerprint, updated_at, signer_ids)
  values (new_id, new_id, me, cert.recipient_name, 'full', p_course_id, cert.course_title, entry, 1, cert.completed_units_count, cert.total_units_count,
    (r ->> 'marked')::int, pct, coalesce(private.grade_letter_for(pct), 'P'), gpa, '4.00 Scale', private.standing_for(gpa), 'active', stamp, 'system_transcript', me,
    upper(substr(encode(sha256(convert_to(concat_ws('|', new_id, me, p_course_id, cert.recipient_name, stamp), 'UTF8')), 'hex'), 1, 32)), now(), private.active_signer_ids())
  on conflict do nothing
  returning * into tr;
  if not found then select * into tr from public.transcripts x where x.user_id = me and x.scope_course_id = p_course_id; end if;
  return tr;
end;
$$;

-- Nobody writes a certificate or transcript any more, not even an administrator: the functions above are the only way.
drop policy if exists certificates_insert on public.certificates;
drop policy if exists transcripts_insert on public.transcripts;
drop trigger if exists certificates_guard_insert on public.certificates;
drop trigger if exists transcripts_guard_insert on public.transcripts;
drop trigger if exists transcripts_a_guard_paid_courses on public.transcripts;
drop function if exists private.guard_certificate_insert();
drop function if exists private.guard_transcript_insert();
drop function if exists private.guard_transcript_paid_courses();
revoke insert on public.certificates, public.transcripts from anon, authenticated;

-- An administrator cancels a document or brings it back. Nothing else on it changes by hand, not even the marks.
create or replace function private.guard_document_update()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  free constant text[] := array['status', 'revoked_at', 'revoked_by_uid', 'revoked_by_name', 'revoked_reason', 'reinstated_at', 'updated_at'];
begin
  if current_user not in ('authenticated', 'anon') or private.is_trusted_backend() then return new; end if;
  if (to_jsonb(new) - free) is distinct from (to_jsonb(old) - free) then
    perform private.deny('Only the status of a document can change: cancelled or active.');
  end if;
  return new;
end;
$$;
drop trigger if exists certificates_guard_update on public.certificates;
drop trigger if exists transcripts_guard_update on public.transcripts;
create trigger certificates_guard_update before update on public.certificates for each row execute function private.guard_document_update();
create trigger transcripts_guard_update before update on public.transcripts for each row execute function private.guard_document_update();
drop function if exists private.guard_certificate_update();
drop function if exists private.guard_transcript_update();

-- ---------------------------------------------------------------------
-- The public check
-- ---------------------------------------------------------------------
-- The learner decides whether someone who checks the document also sees the marks. A child's marks never show.
create or replace function public.set_document_marks_visible(p_id text, p_visible boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  me text := private.app_uid();
begin
  if not private.is_signed_in() then perform private.deny('Please sign in first.'); end if;
  if p_visible and exists (select 1 from private.child_consent(auth.uid()) c where c.id is not null) then
    perform private.deny('The marks of a child stay private.');
  end if;
  update public.certificates set show_marks = coalesce(p_visible, false) where id = p_id and user_id = me;
  if not found then
    update public.transcripts set show_marks = coalesce(p_visible, false) where id = p_id and user_id = me;
    if not found then perform private.deny('This document was not found.'); end if;
  end if;
  return coalesce(p_visible, false);
end;
$$;

-- What anyone learns with the number of a document: is it real, is it still valid, whose is it and for what.
create or replace function public.check_document(p_number text, p_how text default 'manual_id')
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c public.certificates;
  t public.transcripts;
  how text := case when p_how in ('qr_scan', 'manual_id') then p_how else 'manual_id' end;
begin
  if not private.is_valid_id(p_number) then return null; end if;
  select * into c from public.certificates x where x.id = p_number;
  if found then
    -- One line a minute is enough to see that a document was checked.
    insert into public.certificate_verifications (cert_id, id, outcome, verifier_type)
      select c.id, 'ver_' || to_char(now() at time zone 'utc', 'YYYYMMDDHH24MI'), c.status, how on conflict do nothing;
    return jsonb_strip_nulls(jsonb_build_object('kind', case when c.module_id is null then 'course' else 'module' end, 'number', c.id, 'status', c.status,
      'name', c.recipient_name, 'course', c.course_title, 'module', c.module_title, 'moduleCode', c.module_code, 'moduleTerm', c.module_term,
      'serviceId', c.service_id, 'issuedAt', c.issued_at, 'revokedAt', case when c.status = 'revoked' then c.revoked_at end,
      'percent', case when c.show_marks and c.status = 'active' then c.approved_score_percent end,
      'letter', case when c.show_marks and c.status = 'active' then c.approved_grade_letter end));
  end if;
  select * into t from public.transcripts x where x.id = p_number;
  if found then
    insert into public.transcript_verifications (transcript_id, id, outcome, verifier_type)
      select t.id, 'ver_' || to_char(now() at time zone 'utc', 'YYYYMMDDHH24MI'), t.status, how on conflict do nothing;
    return jsonb_strip_nulls(jsonb_build_object('kind', 'transcript', 'number', t.id, 'status', t.status, 'name', t.student_name, 'course', t.scope_label,
      'serviceId', t.courses -> 0 ->> 'serviceId', 'issuedAt', t.issued_at, 'revokedAt', case when t.status = 'revoked' then t.revoked_at end)
      || case when t.show_marks and t.status = 'active' then jsonb_build_object('percent', t.overall_average_percent, 'letter', t.overall_grade_letter,
           'gpa', t.cgpa, 'standing', t.academic_standing,
           'modules', (select jsonb_agg(m.v - 'parts' order by m.ord) from jsonb_array_elements(t.courses -> 0 -> 'modules') with ordinality m(v, ord)))
         else '{}'::jsonb end);
  end if;
  return null;
end;
$$;

-- These gave the whole row, with the marks and the account number, to anyone.
drop function if exists public.get_public_certificate(text);
drop function if exists public.get_public_transcript(text);
drop policy if exists certificate_verifications_insert on public.certificate_verifications;
drop policy if exists transcript_verifications_insert on public.transcript_verifications;

revoke all on function private.active_signer_ids(), private.module_percent(text, text, text), private.course_results(text, text),
  private.course_certificate_problem(text, text), private.document_owner_name(text), private.document_number(text), private.make_certificate(text, text)
  from public, anon, authenticated;
revoke all on function public.save_certificate_signer(integer, text, text, text), public.remove_certificate_signer(integer), public.document_signers(text),
  public.issue_module_certificate(text, text), public.issue_course_certificate(text), public.issue_transcript(text), public.set_document_marks_visible(text, boolean)
  from public, anon;
grant execute on function public.save_certificate_signer(integer, text, text, text), public.remove_certificate_signer(integer), public.document_signers(text),
  public.issue_module_certificate(text, text), public.issue_course_certificate(text), public.issue_transcript(text), public.set_document_marks_visible(text, boolean)
  to authenticated;
revoke all on function public.check_document(text, text) from public;
grant execute on function public.check_document(text, text) to anon, authenticated;
