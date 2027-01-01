-- The introductory letter for industrial training (owner's approval, 1 Jan 2027). The learner asks for it, and the database makes it
-- from its own records, as it does with certificates. A workplace checks its number on the public page; an administrator can cancel it.
-- The table is private: everything goes through the functions below.

create table private.training_letters (
  id text primary key,
  user_id text not null,
  student_name text not null,
  course_id text not null references public.courses (id) on delete cascade,
  course_title text not null,
  service_id text not null,
  module_id text not null,
  module_title text not null,
  module_code text,
  workplace text not null check (char_length(workplace) between 3 and 120),
  town text not null check (char_length(town) between 2 and 60),
  starts_on date not null,
  ends_on date not null check (ends_on > starts_on),
  weeks smallint not null,
  hours smallint not null,
  studied text[] not null default '{}',
  signer_ids uuid[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'revoked')),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by text,
  revoked_reason text check (char_length(revoked_reason) <= 300)
);
create index training_letters_user_idx on private.training_letters (user_id, course_id, module_id);
create index training_letters_course_idx on private.training_letters (course_id);
create trigger a_require_confirmed_age before insert on private.training_letters
  for each row execute function private.require_confirmed_age();
alter table private.training_letters enable row level security;
revoke all on private.training_letters from public, anon, authenticated;

create or replace function private.letter_json(l private.training_letters)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', l.id, 'number', l.id, 'studentName', l.student_name, 'courseId', l.course_id, 'courseTitle', l.course_title,
    'serviceId', l.service_id, 'moduleId', l.module_id, 'moduleTitle', l.module_title, 'moduleCode', l.module_code, 'workplace', l.workplace, 'town', l.town,
    'from', l.starts_on, 'until', l.ends_on, 'weeks', l.weeks, 'hours', l.hours, 'studied', to_jsonb(l.studied), 'status', l.status, 'issuedAt', l.issued_at,
    'revokedAt', l.revoked_at, 'revokedReason', l.revoked_reason))
$$;

-- A new letter. The same workplace and first day give the same letter again.
create or replace function public.make_training_letter(p_course_id text, p_module_id text, p_workplace text, p_town text, p_starts_on date)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me text := private.app_uid();
  -- The training of the national syllabus: six weeks of 40 hours.
  weeks constant integer := 6;
  c public.courses;
  module jsonb;
  l private.training_letters;
  place text := btrim(regexp_replace(coalesce(p_workplace, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
  city text := btrim(regexp_replace(coalesce(p_town, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
  last_day date;
  done text[];
begin
  if not private.is_signed_in() or not private.is_not_suspended() then perform private.deny('Please sign in first.'); end if;
  select * into c from public.courses where id = p_course_id;
  select m into module from jsonb_array_elements(case when jsonb_typeof(c.modules) = 'array' then c.modules else '[]'::jsonb end) m
    where m ->> 'id' = p_module_id and m ->> 'marking' = 'training';
  if module is null then perform private.deny('There is no industrial training in this module.'); end if;
  if not exists (
    select 1 from public.enrolments e
    where e.user_id = me and e.course_id = p_course_id and e.status = 'active'
      and (coalesce(e.access_scope, 'full') = 'full' or (e.access_scope = 'partial_units' and exists (
        select 1 from public.lessons x
        where x.course_id = p_course_id and x.module_id = p_module_id and jsonb_typeof(e.paid_unit_ids) = 'array' and e.paid_unit_ids ? x.id)))
  ) then
    perform private.deny('You get this letter when the module is yours: enrol, and pay for it if the course is not free.');
  end if;
  if char_length(place) not between 3 and 120 then perform private.deny('Write the name of the workplace, up to 120 letters.'); end if;
  if char_length(city) not between 2 and 60 then perform private.deny('Write the town of the workplace, up to 60 letters.'); end if;
  if p_starts_on is null or p_starts_on < private.uganda_today() or p_starts_on > private.uganda_today() + 365 then
    perform private.deny('Choose a first day from today up to one year from now.');
  end if;

  -- One request at a time for a learner, so that the limit holds.
  perform pg_advisory_xact_lock(hashtextextended('training_letter:' || me, 0));
  select * into l from private.training_letters x
    where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id and x.status = 'active'
      and lower(x.workplace) = lower(place) and lower(x.town) = lower(city) and x.starts_on = p_starts_on;
  if found then return private.letter_json(l); end if;
  if (select count(*) from private.training_letters x where x.user_id = me and x.course_id = p_course_id and x.module_id = p_module_id) >= 10 then
    perform private.deny('You have made 10 letters for this training. Please write to us if you need another one.');
  end if;

  -- The last day is a working day.
  last_day := p_starts_on + weeks * 7 - 1;
  last_day := last_day - case extract(isodow from last_day)::int when 6 then 1 when 7 then 2 else 0 end;

  -- The modules before this one that the learner has finished.
  with modules as (
    select m.v ->> 'id' as id, m.v ->> 'title' as title, row_number() over (
      order by coalesce(substring(m.v ->> 'year' from '\d+')::int, 99), m.v ->> 'year',
               coalesce(substring(m.v ->> 'semester' from '\d+')::int, 99), m.v ->> 'semester', m.ord) as n
    from jsonb_array_elements(c.modules) with ordinality m(v, ord)
  )
  select coalesce(array_agg(left(m.title, 120) order by m.n), '{}') into done from modules m
  where m.n < (select n from modules where id = p_module_id) and private.module_certificate_problem(me, p_course_id, m.id) is null;

  insert into private.training_letters (id, user_id, student_name, course_id, course_title, service_id, module_id, module_title, module_code, workplace, town,
    starts_on, ends_on, weeks, hours, studied, signer_ids)
  values (private.document_number('SPT-' || private.academy_code(c.service_id) || '-T'), me, private.document_owner_name(me), c.id,
    coalesce(nullif(left(btrim(coalesce(c.title, '')), 200), ''), 'Sportech Course'), c.service_id, p_module_id, left(btrim(module ->> 'title'), 200),
    nullif(left(btrim(coalesce(module ->> 'code', '')), 60), ''), place, city, p_starts_on, last_day, weeks, weeks * 40, done, private.active_signer_ids())
  returning * into l;
  return private.letter_json(l);
end;
$$;

create or replace function public.my_training_letters(p_course_id text, p_module_id text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(private.letter_json(l) order by l.issued_at desc), '[]'::jsonb) from private.training_letters l
  where private.is_signed_in() and l.user_id = private.app_uid() and l.course_id = p_course_id and l.module_id = p_module_id;
$$;

-- All letters, for the administrators of that academy.
create or replace function public.training_letters_list()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(private.letter_json(l) order by l.issued_at desc), '[]'::jsonb) from private.training_letters l
  where private.is_signed_in() and private.admin_has_education_service(l.service_id);
$$;

create or replace function public.set_training_letter_status(p_id text, p_active boolean, p_reason text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l private.training_letters;
begin
  select * into l from private.training_letters x where x.id = p_id for update;
  if not found or not private.is_signed_in() or not coalesce(private.admin_has_education_service(l.service_id), false) then
    perform private.deny('Only an administrator of this academy can change a letter.');
  end if;
  if p_active is not true and char_length(btrim(coalesce(p_reason, ''))) not between 3 and 300 then
    perform private.deny('Write why you cancel this letter. The learner sees the reason.');
  end if;
  update private.training_letters set status = case when p_active then 'active' else 'revoked' end, revoked_at = case when p_active then null else now() end,
      revoked_by = case when p_active then null else private.app_uid() end, revoked_reason = case when p_active then null else btrim(p_reason) end
    where id = p_id returning * into l;
  return private.letter_json(l);
end;
$$;

-- The signatures on one document, for its owner and for the administrators. Now also those on a letter.
create or replace function public.document_signers(p_id text)
returns table (slot smallint, full_name text, job_title text, signature text)
language sql stable security definer set search_path = ''
as $$
  select s.slot, s.full_name, s.job_title, s.signature
  from (
    select c.user_id, c.signer_ids from public.certificates c where c.id = p_id
    union all
    select t.user_id, t.signer_ids from public.transcripts t where t.id = p_id
    union all
    select l.user_id, l.signer_ids from private.training_letters l where l.id = p_id
  ) d
  join public.certificate_signers s on s.id = any (d.signer_ids)
  where private.is_signed_in() and (d.user_id = private.app_uid() or private.is_education_admin())
  order by s.slot;
$$;

-- What anyone learns with the number of a document, now also of a letter.
create or replace function public.check_document(p_number text, p_how text default 'manual_id')
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c public.certificates;
  t public.transcripts;
  l private.training_letters;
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
  -- The workplace and the town stay off this page: they say where a learner, perhaps a child, will be.
  select * into l from private.training_letters x where x.id = p_number;
  if found then
    return jsonb_strip_nulls(jsonb_build_object('kind', 'training', 'number', l.id, 'status', l.status, 'name', l.student_name, 'course', l.course_title,
      'module', l.module_title, 'moduleCode', l.module_code, 'serviceId', l.service_id, 'issuedAt', l.issued_at, 'startsOn', l.starts_on, 'endsOn', l.ends_on,
      'revokedAt', l.revoked_at));
  end if;
  return null;
end;
$$;

-- The letters of a child go with the rest when the account is deleted.
create or replace function private.delete_child(p_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  select * into r from public.parent_requests q where q.id = p_id and q.status = 'closed' for update;
  if not found then return; end if;
  if r.child_app_uid is not null then
    delete from public.certificates where user_id = r.child_app_uid;
    delete from public.transcripts where user_id = r.child_app_uid;
    delete from public.submissions where user_id = r.child_app_uid;
    delete from public.project_choices where user_id = r.child_app_uid;
    delete from private.final_papers where user_id = r.child_app_uid;
    delete from private.final_permits where user_id = r.child_app_uid;
    delete from private.quiz_tries where user_id = r.child_app_uid;
    delete from private.training_letters where user_id = r.child_app_uid;
    delete from public.progress where user_id = r.child_app_uid;
    delete from public.course_interactions where student_id = r.child_app_uid;
    delete from public.live_session_messages where user_id = r.child_app_uid;
    delete from public.live_session_participants where user_id = r.child_app_uid;
    delete from public.live_session_rtc_peers where viewer_id = r.child_app_uid;
    delete from public.sportech_talk_messages where user_id = r.child_app_uid;
    delete from public.notifications where user_id = r.child_app_uid;
    delete from public.updates_signups where user_id = r.child_app_uid;
    delete from public.error_reports where user_id = r.child_app_uid;
    delete from public.enrolments where user_id = r.child_app_uid;
    delete from public.email_queue where user_id = r.child_app_uid;
  end if;
  delete from public.updates_signups where lower(email) = r.child_email;
  delete from public.enquiries where lower(email) = r.child_email;
  delete from auth.users where id = r.child_user_id;
  delete from public.email_queue where source_id = r.id;
  delete from public.parent_requests where id = r.id;
end;
$$;

revoke all on function private.letter_json(private.training_letters) from public, anon, authenticated;
revoke all on function public.make_training_letter(text, text, text, text, date), public.my_training_letters(text, text), public.training_letters_list(),
  public.set_training_letter_status(text, boolean, text) from public, anon;
grant execute on function public.make_training_letter(text, text, text, text, date), public.my_training_letters(text, text), public.training_letters_list(),
  public.set_training_letter_status(text, boolean, text) to authenticated;
