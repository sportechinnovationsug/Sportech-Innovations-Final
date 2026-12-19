-- =====================================================================
-- Transcripts are checked against real records (task 4.2c)
-- ---------------------------------------------------------------------
-- Before: the learner's browser built the whole transcript (courses,
-- unit results, grades, CGPA) and the database stored it as sent, so a
-- learner could give themselves better grades on a publicly verifiable
-- record.
-- The app seals each transcript with a security code that covers the
-- course list and CGPA, so the database cannot rewrite them. Instead,
-- when a learner (not an Education admin) creates a transcript, the
-- database checks every part of it and refuses it if anything does not
-- match the real records:
--   * the account, name (own profile name or email) and issue date;
--   * every course: an enrolment exists, the unit count is the course's
--     real number of published units, and the completed units are real;
--   * every unit: "completed" only when progress says so, and the score
--     is the real average of the learner's graded, approved work;
--   * every letter grade, grade point, course GPA, CGPA, average and
--     total adds up from those checked unit results.
-- Education admins can still issue transcripts directly.
-- =====================================================================

create or replace function private.grade_letter_for(p_pct numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_pct is null then null
    when p_pct >= 85 then 'A'
    when p_pct >= 70 then 'B'
    when p_pct >= 55 then 'C'
    when p_pct >= 40 then 'D'
    else 'F'
  end;
$$;

create or replace function private.grade_point_for(p_pct numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case private.grade_letter_for(p_pct)
    when 'A' then 4.0 when 'B' then 3.0 when 'C' then 2.0
    when 'D' then 1.0 when 'F' then 0.0 else null
  end;
$$;

create or replace function private.standing_for(p_gpa numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_gpa is null then 'Credit / Progress Record'
    when p_gpa >= 3.6 then 'First Class Standing'
    when p_gpa >= 3.0 then 'Second Class Upper Standing'
    when p_gpa >= 2.0 then 'Good Academic Standing'
    when p_gpa >= 1.0 then 'Pass Standing'
    else 'Academic Probation'
  end;
$$;

-- Percentage of one graded submission, the same way the app works it out.
create or replace function private.submission_percent(p_percentage numeric, p_score numeric, p_max numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_percentage is not null then greatest(0, least(100, round(p_percentage)))
    when p_score is not null and p_max is not null and p_max > 0
      then greatest(0, least(100, round(p_score / p_max * 100)))
    else null
  end;
$$;

-- Real unit score: rounded average of the learner's graded, approved
-- submissions for the unit (by unit, or by one of the unit's assessments).
create or replace function private.real_unit_score(p_user_id text, p_course_id text, p_lesson_id text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(private.submission_percent(s.percentage, s.score, s.max_score)))
  from public.submissions s
  where s.user_id = p_user_id
    and s.course_id = p_course_id
    and s.status = 'graded'
    and (s.grade_approval_status is null or s.grade_approval_status = 'approved')
    and private.submission_percent(s.percentage, s.score, s.max_score) is not null
    and (
      s.lesson_id = p_lesson_id
      or s.material_id in (
        select m.id from public.learning_materials m
        where m.course_id = p_course_id
          and m.lesson_id = p_lesson_id
          and m.publication_status = 'published'
          and (m.approval_status is null or m.approval_status = 'approved')
          and (m.is_gradable is true
               or m.type in ('assignment', 'quiz', 'test', 'project', 'question'))
      )
    );
$$;

-- Real course score (used by the app when no unit has its own score).
create or replace function private.real_course_score(p_user_id text, p_course_id text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(private.submission_percent(s.percentage, s.score, s.max_score)))
  from public.submissions s
  where s.user_id = p_user_id
    and s.course_id = p_course_id
    and s.status = 'graded'
    and (s.grade_approval_status is null or s.grade_approval_status = 'approved')
    and private.submission_percent(s.percentage, s.score, s.max_score) is not null;
$$;

-- Reads an optional number from a JSON object; refuses anything that is not a number.
create or replace function private.json_num(p_obj jsonb, p_key text)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_obj is null or not (p_obj ? p_key) or jsonb_typeof(p_obj -> p_key) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_obj -> p_key) <> 'number' then
    raise exception using errcode = '42501', message = 'This transcript does not match your records.';
  end if;
  return (p_obj ->> p_key)::numeric;
end;
$$;

create or replace function private.guard_transcript_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  mismatch constant text := 'This transcript does not match your records.';
  course_entry jsonb;
  unit_entry jsonb;
  cid text;
  seen_courses text[] := '{}';
  seen_units text[];
  real_total integer;
  real_completed integer;
  claimed_completed numeric;
  claimed_total numeric;
  unit_completed_count integer;
  unit_pct numeric;
  unit_gp numeric;
  unit_letter text;
  real_pct numeric;
  real_course_pct numeric;
  course_gp_sum numeric;
  course_pct_sum numeric;
  course_graded integer;
  course_gpa numeric;
  course_avg numeric;
  course_letter text;
  all_gp_sum numeric := 0;
  all_pct_sum numeric := 0;
  all_graded integer := 0;
  course_gpa_entries integer := 0;
  course_gpa_sum numeric := 0;
  course_pct_entries integer := 0;
  course_pct_entries_sum numeric := 0;
  sum_completed numeric := 0;
  sum_total numeric := 0;
  want_cgpa numeric;
  want_avg numeric;
  want_graded integer;
  issued timestamptz;
  profile_name text;
  profile_email text;
  jwt_email text;
  meta jsonb;
  wanted text;
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin() then return new; end if;

  if new.user_id is distinct from private.app_uid()
     or new.id is distinct from new.verification_id
     or new.issued_by is distinct from 'system_transcript' then
    perform private.deny(mismatch);
  end if;

  -- The name must be the learner's own (same rule as certificates).
  select btrim(pr.display_name), btrim(pr.email) into profile_name, profile_email
  from public.profiles pr where pr.id::text = new.user_id or pr.app_uid = new.user_id
  limit 1;
  jwt_email := btrim(coalesce(auth.jwt() ->> 'email', ''));
  select u.raw_user_meta_data into meta from auth.users u where u.id = auth.uid();
  wanted := upper(btrim(coalesce(new.student_name, '')));
  if wanted = '' or wanted not in (
       upper(coalesce(profile_name, '')), upper(coalesce(profile_email, '')), upper(jwt_email),
       upper(btrim(coalesce(meta ->> 'display_name', ''))),
       upper(btrim(coalesce(meta ->> 'full_name', ''))),
       upper(btrim(coalesce(meta ->> 'name', '')))) then
    perform private.deny('The name on a transcript must be the name or email on your account.');
  end if;

  begin
    issued := new.issued_at::timestamptz;
  exception when others then
    perform private.deny('The transcript issue date is not valid.');
  end;
  if issued > now() + interval '10 minutes' then
    perform private.deny('The transcript issue date cannot be in the future.');
  end if;

  if jsonb_typeof(new.courses) is distinct from 'array'
     or jsonb_array_length(new.courses) < 1
     or jsonb_array_length(new.courses) > 50 then
    perform private.deny(mismatch);
  end if;

  for course_entry in select value from jsonb_array_elements(new.courses) loop
    if jsonb_typeof(course_entry) is distinct from 'object' then perform private.deny(mismatch); end if;
    cid := course_entry ->> 'courseId';
    if cid is null or cid = any(seen_courses) then perform private.deny(mismatch); end if;
    seen_courses := seen_courses || cid;

    if new.scope_course_id is not null and cid is distinct from new.scope_course_id then
      perform private.deny(mismatch);
    end if;

    -- Enrolled (and not cancelled) in this course.
    if not exists (select 1 from public.enrolments e
                   where e.user_id = new.user_id and e.course_id = cid
                     and e.status is distinct from 'cancelled') then
      perform private.deny('A transcript can only list courses you are enrolled in.');
    end if;

    select count(*) into real_total
    from public.lessons l
    where l.course_id = cid and l.publication_status is distinct from 'draft';

    select count(distinct l.id) into real_completed
    from public.lessons l
    join public.progress p
      on p.course_id = l.course_id and p.lesson_id = l.id and p.user_id = new.user_id
    where l.course_id = cid
      and l.publication_status is distinct from 'draft'
      and p.completion_status = 'completed';

    claimed_total := private.json_num(course_entry, 'totalUnits');
    claimed_completed := private.json_num(course_entry, 'completedUnits');
    if claimed_total is distinct from real_total
       or claimed_completed is null or claimed_completed < 0
       or claimed_completed > real_completed
       or private.json_num(course_entry, 'completionPercent') is distinct from
          (case when real_total > 0 then least(100, round(claimed_completed / real_total * 100)) else 0 end) then
      perform private.deny(mismatch);
    end if;

    if jsonb_typeof(course_entry -> 'units') is distinct from 'array'
       or jsonb_array_length(course_entry -> 'units') > 60 then
      perform private.deny(mismatch);
    end if;

    seen_units := '{}';
    unit_completed_count := 0;
    course_gp_sum := 0; course_pct_sum := 0; course_graded := 0;

    for unit_entry in select value from jsonb_array_elements(course_entry -> 'units') loop
      if jsonb_typeof(unit_entry) is distinct from 'object'
         or (unit_entry ->> 'lessonId') is null
         or (unit_entry ->> 'lessonId') = any(seen_units)
         or not exists (select 1 from public.lessons l
                        where l.course_id = cid and l.id = unit_entry ->> 'lessonId'
                          and l.publication_status is distinct from 'draft') then
        perform private.deny(mismatch);
      end if;
      seen_units := seen_units || (unit_entry ->> 'lessonId');

      if jsonb_typeof(unit_entry -> 'isCompleted') is distinct from 'boolean' then
        perform private.deny(mismatch);
      end if;
      if (unit_entry -> 'isCompleted') = 'true'::jsonb then
        if not exists (select 1 from public.progress p
                       where p.user_id = new.user_id and p.course_id = cid
                         and p.lesson_id = unit_entry ->> 'lessonId'
                         and p.completion_status = 'completed') then
          perform private.deny('A transcript can only show units you have completed.');
        end if;
        unit_completed_count := unit_completed_count + 1;
      end if;

      unit_pct := private.json_num(unit_entry, 'scorePercent');
      unit_gp := private.json_num(unit_entry, 'gradePoint');
      unit_letter := unit_entry ->> 'gradeLetter';

      if unit_pct is not null then
        real_pct := private.real_unit_score(new.user_id, cid, unit_entry ->> 'lessonId');
        if real_pct is null or unit_pct <> real_pct then
          perform private.deny('A transcript score does not match your graded work.');
        end if;
        if unit_letter is distinct from private.grade_letter_for(unit_pct)
           or unit_gp is distinct from private.grade_point_for(unit_pct) then
          perform private.deny(mismatch);
        end if;
        course_gp_sum := course_gp_sum + unit_gp;
        course_pct_sum := course_pct_sum + unit_pct;
        course_graded := course_graded + 1;
      else
        if unit_gp is not null
           or unit_letter is distinct from
              (case when (unit_entry -> 'isCompleted') = 'true'::jsonb then 'P' else 'IP' end) then
          perform private.deny(mismatch);
        end if;
      end if;
    end loop;

    -- The completed count must agree with the units listed (when all are listed).
    if jsonb_array_length(course_entry -> 'units') = real_total
       and claimed_completed <> unit_completed_count then
      perform private.deny(mismatch);
    end if;

    -- Course results, worked out from the checked unit results.
    course_gpa := private.json_num(course_entry, 'courseGpa');
    course_avg := private.json_num(course_entry, 'courseAveragePercent');
    course_letter := course_entry ->> 'courseGradeLetter';

    if course_graded > 0 then
      if course_gpa is null or abs(course_gpa - round(course_gp_sum / course_graded, 2)) > 0.006
         or course_avg is distinct from round(course_pct_sum / course_graded)
         or course_letter is distinct from private.grade_letter_for(round(course_pct_sum / course_graded))
         or private.json_num(course_entry, 'gradedUnitsCount') is distinct from course_graded::numeric then
        perform private.deny(mismatch);
      end if;
    elsif course_gpa is not null or course_avg is not null then
      real_course_pct := private.real_course_score(new.user_id, cid);
      if real_course_pct is null
         or course_avg is distinct from real_course_pct
         or course_gpa is distinct from private.grade_point_for(real_course_pct)
         or course_letter is distinct from private.grade_letter_for(real_course_pct)
         or private.json_num(course_entry, 'gradedUnitsCount') is distinct from 1::numeric then
        perform private.deny('A transcript score does not match your graded work.');
      end if;
    else
      if course_letter is distinct from (case when claimed_completed = 0 then 'IP' else 'P' end)
         or coalesce(private.json_num(course_entry, 'gradedUnitsCount'), 0) <> 0 then
        perform private.deny(mismatch);
      end if;
    end if;

    if (course_entry ->> 'courseStanding') is distinct from private.standing_for(course_gpa) then
      perform private.deny(mismatch);
    end if;

    all_gp_sum := all_gp_sum + course_gp_sum;
    all_pct_sum := all_pct_sum + course_pct_sum;
    all_graded := all_graded + course_graded;
    if course_gpa is not null then
      course_gpa_entries := course_gpa_entries + 1;
      course_gpa_sum := course_gpa_sum + course_gpa;
      if course_avg is not null then
        course_pct_entries := course_pct_entries + 1;
        course_pct_entries_sum := course_pct_entries_sum + course_avg;
      end if;
    end if;
    sum_completed := sum_completed + claimed_completed;
    sum_total := sum_total + claimed_total;
  end loop;

  -- Totals and the overall result add up from the checked courses.
  if all_graded > 0 then
    want_cgpa := round(all_gp_sum / all_graded, 2);
    want_avg := round(all_pct_sum / all_graded);
    want_graded := all_graded;
  elsif course_gpa_entries > 0 then
    want_cgpa := round(course_gpa_sum / course_gpa_entries, 2);
    want_avg := case when course_pct_entries > 0
                     then round(course_pct_entries_sum / course_pct_entries) end;
    want_graded := course_gpa_entries;
  else
    want_cgpa := null;
    want_avg := null;
    want_graded := 0;
  end if;

  if new.total_courses_count is distinct from jsonb_array_length(new.courses)::numeric
     or new.completed_units_total is distinct from sum_completed
     or new.total_units_across_scope is distinct from sum_total
     or sum_completed < 1
     or new.transcript_type is distinct from
        (case when sum_total > 0 and sum_completed >= sum_total then 'full' else 'partial' end)
     or new.graded_units_count is distinct from want_graded::numeric
     or (want_cgpa is null) <> (new.cgpa is null)
     or (want_cgpa is not null and abs(new.cgpa - want_cgpa) > 0.006)
     or new.overall_average_percent is distinct from want_avg
     or new.overall_grade_letter is distinct from coalesce(private.grade_letter_for(want_avg), 'P')
     or new.academic_standing is distinct from private.standing_for(new.cgpa) then
    perform private.deny(mismatch);
  end if;

  return new;
end;
$$;

drop trigger if exists transcripts_guard_insert on public.transcripts;
create trigger transcripts_guard_insert
  before insert on public.transcripts
  for each row execute function private.guard_transcript_insert();
