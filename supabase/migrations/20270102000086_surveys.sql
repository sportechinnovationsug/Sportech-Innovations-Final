-- Monitoring Centre, step 3 (owner's wish of 2 Jan 2027): surveys, and the question "why are you leaving?" when somebody
-- deletes the account.
--
-- * Answers are anonymous: private.survey_answers holds no person and no time, only the day. Who was asked is kept apart
--   in private.survey_seen, so that nobody is asked twice.
-- * Only adults are asked, never a child and never the staff. At most one survey in 14 days.
-- * The monitoring team writes surveys and reads the results. Only the super admin publishes and deletes.

create table private.surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 100),
  intro text not null default '' check (char_length(intro) <= 300),
  -- leave: on deleting the account; help: link in an answer of the help desk; course: after a certificate;
  -- order: after a delivered order; app: while using the application; link: whoever has the link.
  moment text not null check (moment in ('leave', 'help', 'course', 'order', 'app', 'link')),
  audience text not null default 'everyone' check (audience in ('everyone', 'education', 'podcast', 'shop', 'fitness')),
  questions jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'closed')),
  again_days integer check (again_days between 30 and 365),
  ends_on date,
  key text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 20),
  created_by text,
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
-- One survey at a time for each of these moments.
create unique index surveys_one_live_idx on private.surveys (moment) where status = 'live' and moment in ('leave', 'help', 'course', 'order');
create table private.survey_answers (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references private.surveys (id) on delete cascade,
  on_day date not null,
  answers jsonb not null,
  about text,
  about_title text
);
create index survey_answers_survey_idx on private.survey_answers (survey_id, on_day);
create table private.survey_seen (
  survey_id uuid not null references private.surveys (id) on delete cascade,
  person text not null,
  about text not null default '',
  on_day date not null,
  answered boolean not null default false,
  times integer not null default 1,
  primary key (survey_id, person, about)
);
create index survey_seen_person_idx on private.survey_seen (person, on_day);
alter table private.surveys enable row level security;
alter table private.survey_answers enable row level security;
alter table private.survey_seen enable row level security;
revoke all on private.surveys, private.survey_answers, private.survey_seen from public, anon, authenticated;

-- Everything about a person goes with the account (also for private.delete_child, which deletes the account).
create or replace function private.forget_survey_person()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.survey_seen where person = old.app_uid;
  return null;
end $$;
revoke all on function private.forget_survey_person() from public, anon, authenticated;
create trigger profiles_forget_surveys after delete on public.profiles for each row execute function private.forget_survey_person();

-- ---------------------------------------------------------------------
-- Questions and answers are checked here, whatever the browser sends
-- ---------------------------------------------------------------------
create or replace function private.survey_clean_questions(p jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  q jsonb;
  n integer := 0;
  v_options jsonb;
  v_id text;
  v_out jsonb := '[]';
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 12 then raise exception 'A survey has between 1 and 12 questions.' using errcode = '22023'; end if;
  for q in select x from jsonb_array_elements(p) x loop
    n := n + 1;
    if char_length(btrim(coalesce(q ->> 'text', ''))) not between 3 and 200 then raise exception 'Question % needs a text of 3 to 200 characters.', n using errcode = '22023'; end if;
    if coalesce(q ->> 'kind', '') not in ('stars', 'score', 'yesno', 'choice', 'choices', 'text') then raise exception 'Question % needs a kind of answer.', n using errcode = '22023'; end if;
    v_options := null;
    if q ->> 'kind' in ('choice', 'choices') then
      select jsonb_agg(btrim(o) order by i) into v_options from jsonb_array_elements_text(case when jsonb_typeof(q -> 'options') = 'array' then q -> 'options' else '[]'::jsonb end) with ordinality t(o, i) where btrim(o) <> '';
      if coalesce(jsonb_array_length(v_options), 0) not between 2 and 12 or exists (select 1 from jsonb_array_elements_text(v_options) o where char_length(o) > 100) then
        raise exception 'Question % needs 2 to 12 choices, each up to 100 characters.', n using errcode = '22023';
      end if;
    end if;
    v_id := q ->> 'id';
    if v_id is null or v_id !~ '^[a-z0-9]{1,20}$' or exists (select 1 from jsonb_array_elements(v_out) o where o ->> 'id' = v_id) then v_id := 'q' || n || substr(md5(n || (q ->> 'text')), 1, 6); end if;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', v_id, 'kind', q ->> 'kind', 'text', btrim(q ->> 'text'), 'must', coalesce(q -> 'must' = 'true'::jsonb, false), 'options', v_options)));
  end loop;
  return v_out;
end $$;
revoke all on function private.survey_clean_questions(jsonb) from public, anon, authenticated;

-- Choices are kept as their place in the list (0, 1, 2…). p_strict: false when somebody leaves, because nothing may stop that.
create or replace function private.survey_clean_answers(p_questions jsonb, p jsonb, p_strict boolean default true)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  q jsonb;
  a jsonb;
  v jsonb;
  v_most integer;
  v_out jsonb := '{}';
begin
  if jsonb_typeof(p) is distinct from 'object' then p := '{}'; end if;
  for q in select x from jsonb_array_elements(p_questions) x loop
    a := p -> (q ->> 'id');
    v := null;
    v_most := case q ->> 'kind' when 'stars' then 5 when 'score' then 10 else coalesce(jsonb_array_length(q -> 'options'), 0) - 1 end;
    if q ->> 'kind' in ('stars', 'score', 'choice') then
      if jsonb_typeof(a) = 'number' and (a #>> '{}') ~ '^[0-9]{1,2}$' and (a #>> '{}')::integer between (case when q ->> 'kind' = 'stars' then 1 else 0 end) and v_most then v := a; end if;
    elsif q ->> 'kind' = 'yesno' then
      if jsonb_typeof(a) = 'boolean' then v := a; end if;
    elsif q ->> 'kind' = 'choices' then
      if jsonb_typeof(a) = 'array' then
        select jsonb_agg(distinct x) into v from jsonb_array_elements(a) x where jsonb_typeof(x) = 'number' and (x #>> '{}') ~ '^[0-9]{1,2}$' and (x #>> '{}')::integer <= v_most;
      end if;
    elsif jsonb_typeof(a) = 'string' then
      v := to_jsonb(nullif(left(btrim(regexp_replace(a #>> '{}', '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g')), 1000), ''));
    end if;
    if v is not null and v <> 'null'::jsonb then v_out := v_out || jsonb_build_object(q ->> 'id', v);
    elsif p_strict and (q ->> 'must')::boolean then raise exception 'Please answer: %', q ->> 'text' using errcode = '22023'; end if;
  end loop;
  if v_out = '{}'::jsonb and p_strict then raise exception 'Please answer at least one question.' using errcode = '22023'; end if;
  return v_out;
end $$;
revoke all on function private.survey_clean_answers(jsonb, jsonb, boolean) from public, anon, authenticated;

create or replace function private.survey_is_open(s private.surveys)
returns boolean language sql stable set search_path = '' as $$
  select s.status = 'live' and (s.ends_on is null or s.ends_on >= private.uganda_today());
$$;
revoke all on function private.survey_is_open(private.surveys) from public, anon, authenticated;

create or replace function private.survey_for_person(s private.surveys, p_about text default null, p_about_title text default null)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'intro', s.intro, 'questions', s.questions, 'about', coalesce(p_about, ''), 'aboutTitle', p_about_title);
$$;
revoke all on function private.survey_for_person(private.surveys, text, text) from public, anon, authenticated;

-- An adult with a confirmed age who does not work here.
create or replace function private.may_be_asked()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and private.is_not_suspended() and private.age_confirmed(auth.uid()) and not private.is_active_admin()
     and not exists (select 1 from public.parent_requests r where r.child_user_id = auth.uid() and r.status <> 'grown');
$$;
revoke all on function private.may_be_asked() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Inside the application
-- ---------------------------------------------------------------------
create or replace function private.due_surveys()
returns table (survey_id uuid, about text, about_title text, rank integer) language sql stable security definer set search_path = '' as $$
  with me as (select private.app_uid() uid, auth.uid() id), found as (
    select s.id, c.about, c.title, 1 rank, s.again_days
      from private.surveys s, me, lateral (
        select c.course_id || coalesce(':' || c.module_id, '') about, coalesce(c.module_title, c.course_title) title, c.issued_at
          from public.certificates c where c.user_id = me.uid and c.status = 'active' and c.issued_at > to_char(now() - interval '60 days', 'YYYY-MM-DD')) c
     where s.moment = 'course' and private.survey_is_open(s)
    union all
    select s.id, o.id, null, 2, s.again_days
      from private.surveys s, me, public.orders o
     where s.moment = 'order' and private.survey_is_open(s) and o.customer_id = me.uid and o.order_status = 'delivered' and o.updated_at > now() - interval '30 days'
    union all
    select s.id, '', null, 3, s.again_days
      from private.surveys s, me join public.profiles p on p.id = me.id
     where s.moment = 'app' and private.survey_is_open(s) and p.created_at < now() - interval '14 days'
       and case s.audience when 'everyone' then true
             when 'education' then exists (select 1 from public.enrolments e where e.user_id = me.uid)
             when 'shop' then exists (select 1 from public.orders o where o.customer_id = me.uid)
             else coalesce(('sportech-' || s.audience) = any (p.registered_platforms), false) end)
  select f.id, f.about, f.title, f.rank from found f, me
   where private.may_be_asked() and not exists (
     select 1 from private.survey_seen n where n.survey_id = f.id and n.person = me.uid and n.about = f.about
       and case when n.answered then f.again_days is null or n.on_day > private.uganda_today() - f.again_days
                else n.times >= 2 or n.on_day > private.uganda_today() - 14 end);
$$;
revoke all on function private.due_surveys() from public, anon, authenticated;

create or replace function public.my_survey()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.may_be_asked() or exists (select 1 from private.survey_seen n where n.person = private.app_uid() and n.on_day > private.uganda_today() - 14) then return null; end if;
  return (select private.survey_for_person(s, d.about, d.about_title) from private.due_surveys() d join private.surveys s on s.id = d.survey_id order by d.rank, s.changed_at, d.about limit 1);
end $$;

-- p_answers null: "Not now".
create or replace function public.my_survey_send(p_id uuid, p_about text, p_answers jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s private.surveys;
  d record;
  v jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('survey:' || coalesce(private.app_uid(), '')));
  select * into d from private.due_surveys() x where x.survey_id = p_id and x.about = coalesce(p_about, '');
  if d.survey_id is null then raise exception 'This survey is closed, or you answered it already. Thank you.' using errcode = 'P0002'; end if;
  select * into s from private.surveys x where x.id = p_id;
  if p_answers is not null then
    v := private.survey_clean_answers(s.questions, p_answers);
    -- The course is kept with the answer, an order never.
    insert into private.survey_answers (survey_id, on_day, answers, about, about_title)
    values (s.id, private.uganda_today(), v, case when s.moment = 'course' then d.about end, case when s.moment = 'course' then d.about_title end);
  end if;
  insert into private.survey_seen as n (survey_id, person, about, on_day, answered) values (s.id, private.app_uid(), d.about, private.uganda_today(), p_answers is not null)
  on conflict (survey_id, person, about) do update set on_day = excluded.on_day, answered = excluded.answered, times = case when n.answered then 1 else n.times + 1 end;
end $$;

-- ---------------------------------------------------------------------
-- By a link: a survey for whoever has the link, or the private key of a help desk answer
-- ---------------------------------------------------------------------
create or replace function private.survey_of_key(p_key text)
returns private.surveys language sql stable security definer set search_path = '' as $$
  select s from private.surveys s
   where private.survey_is_open(s) and case when char_length(p_key) = 64 then s.moment = 'help' and exists (
       select 1 from public.enquiries e where e.id = (private.case_of_key(p_key)).enquiry_id and (private.case_of_key(p_key)).first_answer_at is not null and not private.is_child_email(e.email)) else s.moment = 'link' and s.key = p_key end
   limit 1;
$$;
revoke all on function private.survey_of_key(text) from public, anon, authenticated;

create or replace function public.survey_open(p_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s private.surveys := private.survey_of_key(p_key);
begin
  if s.id is null then return null; end if;
  if s.moment = 'help' and exists (select 1 from private.survey_seen n where n.survey_id = s.id and n.person = 'case:' || (private.case_of_key(p_key)).number) then return jsonb_build_object('done', true); end if;
  return private.survey_for_person(s);
end $$;

create or replace function public.survey_send(p_key text, p_answers jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s private.surveys := private.survey_of_key(p_key);
  v jsonb;
  v_case text := 'case:' || (private.case_of_key(p_key)).number;
begin
  if s.id is null then raise exception 'This survey is closed. Thank you for your interest.' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtext('survey:' || s.id));
  if (select count(*) from private.survey_answers a where a.survey_id = s.id and a.on_day = private.uganda_today()) >= 500 then raise exception 'We received many answers today. Please try again tomorrow.' using errcode = '42501'; end if;
  v := private.survey_clean_answers(s.questions, p_answers);
  if s.moment = 'help' then
    insert into private.survey_seen (survey_id, person, on_day, answered) values (s.id, v_case, private.uganda_today(), true) on conflict do nothing;
    if not found then raise exception 'You answered these questions already. Thank you.' using errcode = '22023'; end if;
  end if;
  insert into private.survey_answers (survey_id, on_day, answers) values (s.id, private.uganda_today(), v);
end $$;

-- ---------------------------------------------------------------------
-- Why are you leaving? The answer is saved together with deleting the account, so a person who stays leaves no answer.
-- ---------------------------------------------------------------------
create or replace function public.leave_survey()
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.survey_for_person(s) from private.surveys s
   where s.moment = 'leave' and private.survey_is_open(s) and auth.uid() is not null
     and not exists (select 1 from public.parent_requests r where r.child_user_id = auth.uid() and r.status <> 'grown') limit 1;
$$;

create or replace function public.delete_own_account_why(p_answers jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s private.surveys;
  v jsonb;
begin
  begin
    select * into s from private.surveys x where x.moment = 'leave' and private.survey_is_open(x) limit 1;
    if s.id is not null and public.leave_survey() is not null then
      v := private.survey_clean_answers(s.questions, p_answers, false);
      if v <> '{}'::jsonb then insert into private.survey_answers (survey_id, on_day, answers) values (s.id, private.uganda_today(), v); end if;
    end if;
  exception when others then
    raise warning 'reason for leaving not saved: %', sqlerrm; -- Nothing about a survey may stop somebody from leaving.
  end;
  perform public.delete_own_account();
end $$;

-- ---------------------------------------------------------------------
-- The Monitoring Centre
-- ---------------------------------------------------------------------
create or replace function private.survey_row(s private.surveys)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'intro', s.intro, 'moment', s.moment, 'audience', s.audience, 'questions', s.questions, 'status', s.status, 'againDays', s.again_days,
    'endsOn', s.ends_on, 'ended', s.status = 'live' and not private.survey_is_open(s), 'key', case when s.moment = 'link' then s.key end, 'changedAt', s.changed_at,
    'answers', (select count(*) from private.survey_answers a where a.survey_id = s.id),
    'asked', case when s.moment in ('course', 'order', 'app') then (select count(*) from private.survey_seen n where n.survey_id = s.id) end);
$$;
revoke all on function private.survey_row(private.surveys) from public, anon, authenticated;

create or replace function public.monitor_surveys()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return jsonb_build_object('mayPublish', private.is_super_admin(), 'surveys', coalesce((select jsonb_agg(private.survey_row(s) order by array_position(array['live', 'draft', 'closed'], s.status), s.changed_at desc, s.id) from private.surveys s), '[]'::jsonb));
end $$;

create or replace function public.monitor_survey_save(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s private.surveys;
  v_questions jsonb := private.survey_clean_questions(p -> 'questions');
  v_title text := btrim(coalesce(p ->> 'title', ''));
begin
  perform private.need_monitor();
  if char_length(v_title) not between 3 and 100 then raise exception 'Please give the survey a name of 3 to 100 characters.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p ->> 'intro', ''))) > 300 then raise exception 'The short text can have up to 300 characters.' using errcode = '22023'; end if;
  if coalesce(p ->> 'moment', '') not in ('leave', 'help', 'course', 'order', 'app', 'link') then raise exception 'Please choose when the survey is shown.' using errcode = '22023'; end if;
  if coalesce(p ->> 'audience', 'everyone') not in ('everyone', 'education', 'podcast', 'shop', 'fitness') then raise exception 'Please choose who sees the survey.' using errcode = '22023'; end if;
  if p_id is null then
    if (select count(*) from private.surveys) >= 200 then raise exception 'There are 200 surveys already. Please delete one first.' using errcode = '22023'; end if;
    insert into private.surveys (title, moment, questions, created_by) values (v_title, p ->> 'moment', v_questions, private.app_uid()) returning * into s;
  else
    select * into s from private.surveys x where x.id = p_id for update;
    if s.id is null then raise exception 'This survey is no longer there.' using errcode = 'P0002'; end if;
    if s.status = 'live' then raise exception 'Please stop the survey first, then change it.' using errcode = '22023'; end if;
    if (v_questions is distinct from s.questions or p ->> 'moment' <> s.moment) and exists (select 1 from private.survey_answers a where a.survey_id = s.id) then
      raise exception 'People answered this survey already, so its questions stay as they are. Make a copy to change them.' using errcode = '22023';
    end if;
  end if;
  update private.surveys x set title = v_title, intro = btrim(coalesce(p ->> 'intro', '')), moment = p ->> 'moment', audience = case when p ->> 'moment' = 'app' then coalesce(p ->> 'audience', 'everyone') else 'everyone' end,
    questions = v_questions, again_days = case when p ->> 'moment' = 'app' and (p ->> 'againDays') ~ '^[0-9]{2,3}$' then greatest(30, least(365, (p ->> 'againDays')::integer)) end,
    ends_on = case when (p ->> 'endsOn') ~ '^\d{4}-\d{2}-\d{2}$' then (p ->> 'endsOn')::date end, changed_at = now()
  where x.id = s.id returning * into s;
  return private.survey_row(s);
end $$;

-- p_do: publish, stop, copy, delete
create or replace function public.monitor_survey_do(p_id uuid, p_do text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s private.surveys;
begin
  perform private.need_monitor();
  select * into s from private.surveys x where x.id = p_id for update;
  if s.id is null then raise exception 'This survey is no longer there.' using errcode = 'P0002'; end if;
  if p_do in ('publish', 'delete') and not private.is_super_admin() then raise exception 'Only the super admin can do this.' using errcode = '42501'; end if;
  if p_do = 'publish' then
    if s.ends_on < private.uganda_today() then raise exception 'The last day is over. Please change it first.' using errcode = '22023'; end if;
    if s.moment not in ('app', 'link') and exists (select 1 from private.surveys x where x.moment = s.moment and x.status = 'live' and x.id <> s.id) then
      raise exception 'Another survey is shown at this moment already. Please stop that one first.' using errcode = '22023';
    end if;
    update private.surveys x set status = 'live', changed_at = now() where x.id = s.id;
  elsif p_do = 'stop' then
    update private.surveys x set status = 'closed', changed_at = now() where x.id = s.id and x.status = 'live';
  elsif p_do = 'copy' then
    insert into private.surveys (title, intro, moment, audience, questions, again_days, created_by) values (left(s.title, 93) || ' (copy)', s.intro, s.moment, s.audience, s.questions, s.again_days, private.app_uid());
  elsif p_do = 'delete' then
    if s.status = 'live' then raise exception 'Please stop the survey first.' using errcode = '22023'; end if;
    delete from private.surveys x where x.id = s.id;
  else
    raise exception 'This cannot be done here.' using errcode = '22023';
  end if;
  return public.monitor_surveys();
end $$;

-- p_days: only the last so many days. p_about: one course; only with at least 3 answers, so that nobody is recognised.
create or replace function public.monitor_survey_results(p_id uuid, p_days integer default null, p_about text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s private.surveys;
  v_total integer;
  v jsonb;
begin
  perform private.need_monitor();
  select * into s from private.surveys x where x.id = p_id;
  if s.id is null then raise exception 'This survey is no longer there.' using errcode = 'P0002'; end if;
  if p_about is not null and (select count(*) from private.survey_answers a where a.survey_id = s.id and a.about = p_about) < 3 then raise exception 'There are not enough answers about this course yet.' using errcode = '22023'; end if;
  with mine as (select a.* from private.survey_answers a where a.survey_id = s.id and (p_days is null or a.on_day > private.uganda_today() - p_days) and (p_about is null or a.about = p_about)),
  parts as (select q.n, q.q ->> 'id' id, q.q ->> 'kind' kind, m.on_day, m.answers -> (q.q ->> 'id') a from jsonb_array_elements(s.questions) with ordinality q(q, n) left join mine m on m.answers ? (q.q ->> 'id'))
  select (select count(*) from mine), jsonb_agg(x.r order by x.n) into v_total, v from (
    select p.n, jsonb_build_object('id', p.id, 'answered', count(p.a),
      'average', case when p.kind in ('stars', 'score') then round(avg((p.a #>> '{}')::numeric) filter (where p.kind in ('stars', 'score')), 1) end,
      'counts', case when p.kind <> 'text' then coalesce((select jsonb_object_agg(c.k, c.n) from (
          select e.k, count(*) n from parts y, lateral (select z #>> '{}' k from jsonb_array_elements(case when jsonb_typeof(y.a) = 'array' then y.a else jsonb_build_array(y.a) end) z) e where y.id = p.id and y.a is not null group by e.k) c), '{}'::jsonb) end,
      'texts', case when p.kind = 'text' then coalesce((select jsonb_agg(jsonb_build_object('text', t.a #>> '{}', 'day', t.on_day) order by t.on_day desc, md5(t.a::text)) from (
          select y.a, y.on_day from parts y where y.id = p.id and y.a is not null order by y.on_day desc limit 300) t), '[]'::jsonb) end) r
      from parts p group by p.n, p.id, p.kind) x;
  return jsonb_build_object('survey', private.survey_row(s), 'total', v_total, 'questions', v,
    'abouts', coalesce((select jsonb_agg(jsonb_build_object('about', g.about, 'title', g.title, 'answers', g.n) order by g.title) from (
      select a.about, max(a.about_title) title, count(*) n from private.survey_answers a where a.survey_id = s.id and a.about is not null group by a.about having count(*) >= 3) g), '[]'::jsonb));
end $$;

revoke all on function public.my_survey(), public.my_survey_send(uuid, text, jsonb), public.survey_open(text), public.survey_send(text, jsonb), public.leave_survey(), public.delete_own_account_why(jsonb),
  public.monitor_surveys(), public.monitor_survey_save(uuid, jsonb), public.monitor_survey_do(uuid, text), public.monitor_survey_results(uuid, integer, text) from public, anon;
grant execute on function public.my_survey(), public.my_survey_send(uuid, text, jsonb), public.leave_survey(), public.delete_own_account_why(jsonb),
  public.monitor_surveys(), public.monitor_survey_save(uuid, jsonb), public.monitor_survey_do(uuid, text), public.monitor_survey_results(uuid, integer, text) to authenticated;
grant execute on function public.survey_open(text), public.survey_send(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- The ready-made surveys. Only the one about leaving is on; the super admin publishes the others.
-- ---------------------------------------------------------------------
insert into private.surveys (title, intro, moment, audience, again_days, status, questions) values
  ('Why are you leaving?', 'We are sorry to see you go. Your answer helps us to improve. It is saved without your name.', 'leave', 'everyone', null, 'live', private.survey_clean_questions($q$[
    {"id": "reason", "kind": "choice", "text": "What is the main reason?", "options": ["I do not use it any more", "I did not find what I need", "It is hard to use", "Something did not work", "It costs too much", "It uses too much internet data", "I am worried about my privacy", "I have another account", "Another reason"]},
    {"id": "better", "kind": "text", "text": "What should we do better?"},
    {"id": "back", "kind": "yesno", "text": "Could you come back one day?"}]$q$)),
  ('How was our help?', 'Three short questions about the answer you got. Your name is not saved with them.', 'help', 'everyone', null, 'draft', private.survey_clean_questions($q$[
    {"id": "solved", "kind": "yesno", "text": "Did our answer solve your problem?", "must": true},
    {"id": "stars", "kind": "stars", "text": "How happy are you with our help?", "must": true},
    {"id": "better", "kind": "text", "text": "What could we have done better?"}]$q$)),
  ('How was your course?', 'Well done on your certificate. Please tell us how the course was. Your name is not saved with the answers.', 'course', 'everyone', null, 'draft', private.survey_clean_questions($q$[
    {"id": "stars", "kind": "stars", "text": "How good was the course in all?", "must": true},
    {"id": "clear", "kind": "stars", "text": "How clear were the notes and examples?"},
    {"id": "level", "kind": "choice", "text": "How hard was it?", "options": ["Too easy", "Just right", "Too hard"]},
    {"id": "best", "kind": "choices", "text": "What helped you most?", "options": ["The notes", "The videos", "The exercises and quizzes", "The project", "The educator", "Live classes"]},
    {"id": "better", "kind": "text", "text": "What should we change?"},
    {"id": "recommend", "kind": "score", "text": "How likely are you to recommend this course to a friend?"}]$q$)),
  ('How was your order?', 'Your order has arrived. Please tell us how it went. Your name is not saved with the answers.', 'order', 'everyone', null, 'draft', private.survey_clean_questions($q$[
    {"id": "stars", "kind": "stars", "text": "How happy are you with the product?", "must": true},
    {"id": "delivery", "kind": "stars", "text": "How was the delivery or pickup?"},
    {"id": "match", "kind": "yesno", "text": "Was the product as shown on the website?"},
    {"id": "better", "kind": "text", "text": "What should we do better?"}]$q$)),
  ('How do you like Sportech?', 'Five short questions. They take about one minute, and your name is not saved with the answers.', 'app', 'everyone', 90, 'draft', private.survey_clean_questions($q$[
    {"id": "recommend", "kind": "score", "text": "How likely are you to recommend Sportech to a friend?", "must": true},
    {"id": "easy", "kind": "stars", "text": "How easy is it to find what you need?"},
    {"id": "uses", "kind": "choices", "text": "What do you use?", "options": ["Courses", "Podcast", "Shop", "Fitness", "News"]},
    {"id": "slow", "kind": "choice", "text": "How does it work on your phone?", "options": ["Fast", "Sometimes slow", "Often slow", "I use a computer"]},
    {"id": "better", "kind": "text", "text": "If you could change one thing, what would it be?"}]$q$));

-- The answer of the help desk asks "How was our help?" while that survey is on. Only this one line of the function changes.
do $patch$
declare
  f text := pg_get_functiondef('public.email_queue_take(integer)'::regprocedure);
  a text := $x$'writeBack', c.reply_key,$x$;
begin
  if (length(f) - length(replace(f, a, ''))) <> length(a) then raise exception 'email_queue_take is not as expected'; end if;
  execute replace(f, a, a || $x$ 'rate', exists (select 1 from private.surveys s where s.moment = 'help' and private.survey_is_open(s)) and not private.is_child_email(e.email),$x$);
end $patch$;
