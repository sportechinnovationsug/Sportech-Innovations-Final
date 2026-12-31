-- Certificates without percentages (grading, step 6; the owner's wish): the certificate of a course shows the class of the award and the CGPA,
-- the certificate of a module shows its grade. The public check follows, also for transcripts: no percentages.

alter table public.certificates add column cgpa numeric check (cgpa between 0 and 5), add column award_class text;

-- As before, with the CGPA and the class.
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
  results jsonb;
  points numeric;
  award text;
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
    results := private.course_results(me, p_course_id);
    pct := (results ->> 'percent')::numeric;
    points := (results ->> 'gpa')::numeric;
    award := nullif(private.standing_for(points), 'Completed');
  end if;

  select * into cert from public.certificates x where x.user_id = me and x.course_id = p_course_id and x.module_id is not distinct from p_module_id;
  if found then
    if cert.status = 'active' and ((pct is not null and (cert.approved_score_percent, cert.cgpa, cert.award_class) is distinct from (pct, points, award))
                                   or (cert.signer_ids = '{}' and private.active_signer_ids() <> '{}')) then
      update public.certificates set approved_score_percent = coalesce(pct, approved_score_percent),
          approved_grade_letter = coalesce(private.grade_letter_for(pct), approved_grade_letter),
          cgpa = case when pct is null then cgpa else points end, award_class = case when pct is null then award_class else award end,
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
    status, issued_at, issued_by, issued_by_uid, security_fingerprint, updated_at, module_id, module_title, module_code, module_term, signer_ids, cgpa, award_class)
  values (new_id, new_id, me, person, c.id, coalesce(nullif(left(btrim(coalesce(c.title, '')), 200), ''), 'Sportech Course'), c.service_id,
    nullif(left(btrim(coalesce(c.category, '')), 100), ''), nullif(left(btrim(coalesce(c.subcategory, '')), 120), ''),
    nullif(left(btrim(coalesce(c.sport_id, '')), 64), ''), nullif(left(coalesce(c.level, ''), 40), ''),
    case when p_module_id is null then nullif(left(btrim(coalesce(c.duration, '')), 60), '') end,
    nullif(left(btrim(coalesce(c.instructor_name, '')), 120), ''), nullif(left(btrim(coalesce(c.instructor_role, '')), 120), ''),
    parts, parts, pct, private.grade_letter_for(pct), 'active', stamp, 'system_completion', me,
    upper(substr(encode(sha256(convert_to(concat_ws('|', new_id, me, c.id, p_module_id, person, stamp), 'UTF8')), 'hex'), 1, 32)), now(),
    p_module_id, left(btrim(module ->> 'title'), 200), nullif(left(btrim(coalesce(module ->> 'code', '')), 60), ''),
    nullif(concat_ws(', ', nullif(btrim(coalesce(module ->> 'year', '')), ''), nullif(btrim(coalesce(module ->> 'semester', '')), '')), ''),
    private.active_signer_ids(), points, award)
  on conflict do nothing
  returning * into cert;
  if not found then
    select * into cert from public.certificates x where x.user_id = me and x.course_id = p_course_id and x.module_id is not distinct from p_module_id;
  end if;
  return cert;
end;
$$;

-- As before, without percentages.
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
      'letter', case when c.show_marks and c.status = 'active' and c.module_id is not null then c.approved_grade_letter end,
      'gpa', case when c.show_marks and c.status = 'active' then c.cgpa end,
      'standing', case when c.show_marks and c.status = 'active' then c.award_class end));
  end if;
  select * into t from public.transcripts x where x.id = p_number;
  if found then
    insert into public.transcript_verifications (transcript_id, id, outcome, verifier_type)
      select t.id, 'ver_' || to_char(now() at time zone 'utc', 'YYYYMMDDHH24MI'), t.status, how on conflict do nothing;
    return jsonb_strip_nulls(jsonb_build_object('kind', 'transcript', 'number', t.id, 'status', t.status, 'name', t.student_name, 'course', t.scope_label,
      'serviceId', t.courses -> 0 ->> 'serviceId', 'issuedAt', t.issued_at, 'revokedAt', case when t.status = 'revoked' then t.revoked_at end)
      || case when t.show_marks and t.status = 'active' then jsonb_build_object('gpa', t.cgpa, 'standing', t.academic_standing,
           'modules', (select jsonb_agg(m.v - array['parts', 'percent', 'coursework', 'project', 'final'] order by m.ord) from jsonb_array_elements(t.courses -> 0 -> 'modules') with ordinality m(v, ord)))
         else '{}'::jsonb end);
  end if;
  return null;
end;
$$;
