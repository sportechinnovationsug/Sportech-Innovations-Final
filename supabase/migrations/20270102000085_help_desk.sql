-- Monitoring Centre, step 2 (owner's plan of 2 Jan 2027): the help desk.
--
-- * A message is still a row of `enquiries` with its four states, so the Enquiries pages of the services go on working:
--   new and in_review = waiting for us, responded = answered, archived = closed.
-- * What the help desk adds is in private tables: who handles it, the answers, the notes of the team and the history.
-- * The person gets each answer by email, with a private link to write back into the same conversation.
-- * A message of a child is shown without the name and the address.

create table private.help_cases (
  enquiry_id text primary key references public.enquiries (id) on delete cascade,
  number bigint generated always as identity unique,
  reply_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  urgent boolean not null default false,
  handler text,
  handler_name text,
  waiting_since timestamptz not null default now(),
  first_answer_at timestamptz,
  closed_at timestamptz,
  last_at timestamptz not null default now()
);
create table private.help_entries (
  id text primary key default 'he_' || replace(gen_random_uuid()::text, '-', ''),
  enquiry_id text not null references private.help_cases (enquiry_id) on delete cascade,
  kind text not null check (kind in ('answer', 'person', 'note', 'event')),
  body text not null check (char_length(body) between 1 and 4000),
  by_uid text,
  by_name text,
  at timestamptz not null default clock_timestamp()
);
create index help_entries_case_idx on private.help_entries (enquiry_id, at);
create index help_entries_time_idx on private.help_entries (kind, at);
create table private.help_ready_answers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 3000),
  changed_by text,
  changed_at timestamptz not null default now()
);
alter table private.help_cases enable row level security;
alter table private.help_entries enable row level security;
alter table private.help_ready_answers enable row level security;
revoke all on private.help_cases, private.help_entries, private.help_ready_answers from public, anon, authenticated;

insert into private.help_ready_answers (title, body) values
  ('We are looking into it', 'Thank you for writing to us. We are looking into this and will write to you again as soon as we know more.'),
  ('We need more details', 'Thank you for writing to us. To help you, we need a little more:' || chr(10) || '- Which page were you on?' || chr(10) || '- What did you press, and what did you see?' || chr(10) || '- Which phone or computer do you use?' || chr(10) || 'Please use the button in this email to write back.'),
  ('Forgot the password', 'You can choose a new password yourself. Press "Sign in", then "Forgot password?", and write your email address. We email you a link. If you do not see it, please look in your Spam folder too.'),
  ('The confirmation email did not come', 'Please look in your Spam folder first. If it is not there, sign in and ask for the email again. If it still does not come, write back and we will help you.'),
  ('Payment: what we need', 'We are sorry about the trouble with your payment. Please write back with the course or order number, the amount, the date and the confirmation code. Never send us your PIN or password.'),
  ('Joining under 18', 'People under 18 can join after a parent or guardian agrees and we have phoned them. Please ask your parent or guardian to follow the steps when you create the account.');

-- ---------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------
create or replace function private.my_name()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(nullif(btrim(p.display_name), ''), p.email) from public.profiles p where p.id = auth.uid()), 'Sportech');
$$;
revoke all on function private.my_name() from public, anon, authenticated;

create or replace function private.is_child_email(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.parent_requests r left join auth.users u on u.id = r.child_user_id
     where r.status <> 'grown' and lower(btrim(coalesce(p_email, ''))) in (lower(r.child_email), lower(u.email)));
$$;
revoke all on function private.is_child_email(text) from public, anon, authenticated;

-- Signing in, paying, and the safety of people cannot wait (the topics of the Help Centre).
create or replace function private.is_urgent_subject(p_subject text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_subject, '') ~* '^Help: (Safety and privacy|Payments and refunds|Account and sign-in)';
$$;
revoke all on function private.is_urgent_subject(text) from public, anon, authenticated;

-- The people who can work here: the super admin, and the active admins with the monitoring role.
create or replace function private.desk_people()
returns table (uid text, name text, is_owner boolean) language sql stable security definer set search_path = '' as $$
  select p.app_uid, coalesce(nullif(btrim(p.display_name), ''), p.email), s.email is not null
    from public.profiles p
    left join private.super_admin_emails s on s.email = lower(p.email)
   where coalesce(p.status, 'active') = 'active'
     and (s.email is not null or exists (
       select 1 from public.admins a where a.id = p.app_uid and coalesce(a.status, 'active') = 'active' and 'sportech-monitoring' = any (a.assigned_platforms)));
$$;
revoke all on function private.desk_people() from public, anon, authenticated;

create or replace function private.desk_event(p_id text, p_text text)
returns void language sql security definer set search_path = '' as $$
  insert into private.help_entries (enquiry_id, kind, body, by_uid, by_name) values (p_id, 'event', p_text, private.app_uid(), private.my_name());
$$;
revoke all on function private.desk_event(text, text) from public, anon, authenticated;

-- An email "something waits for you", without a word of the message. At most 30 a day for a person.
create or replace function private.tell_desk(p_id text, p_only text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_queue (kind, source_id, user_id)
  select 'desk_alert', p_id, d.uid
    from private.desk_people() d
   where d.uid is distinct from private.app_uid()
     and case when p_only is not null then d.uid = p_only
              else not d.is_owner or not exists (select 1 from private.desk_people() x where not x.is_owner) end
     and not exists (select 1 from public.email_queue q where q.kind = 'desk_alert' and q.source_id = p_id and q.user_id = d.uid and q.status in ('waiting', 'sending'))
     and (select count(*) from public.email_queue q where q.kind = 'desk_alert' and q.user_id = d.uid and q.created_at > now() - interval '1 day') < 30;
exception when others then
  raise warning 'help desk email not queued: %', sqlerrm;
end $$;
revoke all on function private.tell_desk(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Every message opens a case. A state changed on the page of a service is written in the history.
-- ---------------------------------------------------------------------
create or replace function private.open_help_case()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_urgent boolean := private.is_urgent_subject(new.subject);
begin
  insert into private.help_cases (enquiry_id, urgent, waiting_since, last_at) values (new.id, v_urgent, new.created_at, new.created_at);
  -- The owner has an email about every new message already; this one is for the team.
  if v_urgent and exists (select 1 from private.desk_people() d where not d.is_owner) then perform private.tell_desk(new.id); end if;
  return null;
end $$;
revoke all on function private.open_help_case() from public, anon, authenticated;
create trigger enquiries_open_case after insert on public.enquiries for each row execute function private.open_help_case();

create or replace function private.follow_enquiry_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_by_desk boolean := coalesce(current_setting('sportech.help_desk', true), '') = 'on';
begin
  update private.help_cases c set
    waiting_since = case when new.status in ('new', 'in_review') and old.status in ('responded', 'archived') then now() else c.waiting_since end,
    first_answer_at = case when new.status = 'responded' then coalesce(c.first_answer_at, now()) else c.first_answer_at end,
    closed_at = case when new.status = 'archived' then now() end,
    last_at = clock_timestamp()
  where c.enquiry_id = new.id;
  if not v_by_desk and found then
    perform private.desk_event(new.id, case new.status when 'responded' then 'Marked as answered on the page of the service' when 'archived' then 'Closed on the page of the service'
      when 'in_review' then 'Marked as being looked at on the page of the service' else 'Marked as new on the page of the service' end);
  end if;
  return null;
end $$;
revoke all on function private.follow_enquiry_status() from public, anon, authenticated;
create trigger enquiries_follow_status after update of status on public.enquiries
  for each row when (old.status is distinct from new.status) execute function private.follow_enquiry_status();

insert into private.help_cases (enquiry_id, urgent, waiting_since, first_answer_at, closed_at, last_at)
select e.id, private.is_urgent_subject(e.subject), e.created_at, case when e.status = 'responded' then coalesce(e.updated_at, e.created_at) end,
       case when e.status = 'archived' then coalesce(e.updated_at, e.created_at) end, coalesce(e.updated_at, e.created_at)
  from public.enquiries e order by e.created_at;

-- ---------------------------------------------------------------------
-- What the help desk sees
-- ---------------------------------------------------------------------
create or replace function private.help_case_json(e public.enquiries, c private.help_cases, p_full boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'number', c.number, 'subject', coalesce(nullif(e.subject, ''), 'No subject'), 'service', e.service_id,
    'child', k.child, 'name', case when k.child then 'A child' else e.name end,
    'status', e.status, 'urgent', c.urgent, 'late', e.status in ('new', 'in_review') and not c.urgent and private.working_days_after(c.waiting_since, 2) < now(),
    'handler', c.handler, 'handlerName', c.handler_name, 'mine', c.handler is not null and c.handler = private.app_uid(),
    'sentAt', e.created_at, 'waitingSince', c.waiting_since, 'lastAt', c.last_at,
    'wroteBack', exists (select 1 from private.help_entries h where h.enquiry_id = e.id and h.kind = 'person'),
    'start', left(regexp_replace(e.message, '\s+', ' ', 'g'), 140))
  || case when p_full then jsonb_build_object(
    'email', case when not k.child then e.email end, 'phone', case when not k.child then nullif(e.phone, '') end,
    'message', e.message, 'firstAnswerAt', c.first_answer_at,
    'canEmail', e.email ~* '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$',
    'others', case when k.child then 0 else (select count(*) from public.enquiries o where o.id <> e.id and private.mailbox(o.email) = private.mailbox(e.email)) end,
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'kind', h.kind, 'body', h.body, 'by', h.by_name, 'at', h.at,
        'email', case when h.kind = 'answer' then (select case when q.status in ('failed', 'skipped') then 'failed' when q.status = 'sent' then 'sent' else 'waiting' end
                   from public.email_queue q where q.source_id = h.id and q.kind = 'question_answer' limit 1) end) order by h.at, h.id)
      from private.help_entries h where h.enquiry_id = e.id), '[]'::jsonb)) else '{}'::jsonb end
  from (select private.is_child_email(e.email) child) k;
$$;
revoke all on function private.help_case_json(public.enquiries, private.help_cases, boolean) from public, anon, authenticated;

create or replace function private.need_monitor()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_monitor() then raise exception 'Only the monitoring team can open this.' using errcode = '42501'; end if;
end $$;
revoke all on function private.need_monitor() from public, anon, authenticated;

-- p_show: waiting, answered or closed. The urgent ones first, then those who wait the longest.
create or replace function public.monitor_cases(p_show text default 'waiting')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return jsonb_build_object(
    'counts', (select jsonb_build_object('waiting', count(*) filter (where e.status in ('new', 'in_review')), 'answered', count(*) filter (where e.status = 'responded'), 'closed', count(*) filter (where e.status = 'archived'))
               from public.enquiries e),
    'cases', coalesce((select jsonb_agg(private.help_case_json(x.e, x.c, false) order by x.n) from (
      select e, c, row_number() over (order by case when p_show = 'waiting' then not c.urgent end, case when p_show = 'waiting' then c.waiting_since end, c.last_at desc, c.number) n
        from public.enquiries e join private.help_cases c on c.enquiry_id = e.id
       where case p_show when 'waiting' then e.status in ('new', 'in_review') when 'answered' then e.status = 'responded' else e.status = 'archived' end
       order by n limit 200) x), '[]'::jsonb),
    'team', (select jsonb_agg(jsonb_build_object('uid', d.uid, 'name', d.name) order by d.name) from private.desk_people() d));
end $$;

create or replace function public.monitor_case(p_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform private.need_monitor();
  select private.help_case_json(e, c, true) into v from public.enquiries e join private.help_cases c on c.enquiry_id = e.id where e.id = p_id;
  if v is null then raise exception 'This message is no longer there.' using errcode = 'P0002'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------------
-- What the help desk does
-- ---------------------------------------------------------------------
-- p_seen is the 'lastAt' on the screen: two people never answer the same message without knowing it.
create or replace function public.monitor_case_write(p_id text, p_kind text, p_text text, p_seen timestamptz default null, p_close boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries;
  c private.help_cases;
  v_text text := btrim(regexp_replace(coalesce(p_text, ''), '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g'));
  v_entry text;
begin
  perform private.need_monitor();
  if p_kind is null or p_kind not in ('answer', 'note') then raise exception 'Choose an answer or a note.' using errcode = '22023'; end if;
  if char_length(v_text) < 2 or char_length(v_text) > 4000 then raise exception 'Please write between 2 and 4,000 characters.' using errcode = '22023'; end if;
  select * into c from private.help_cases x where x.enquiry_id = p_id for update;
  select * into e from public.enquiries x where x.id = p_id for update;
  if c.enquiry_id is null or e.id is null then raise exception 'This message is no longer there.' using errcode = 'P0002'; end if;
  if p_kind = 'answer' then
    if p_seen is not null and c.last_at <> p_seen then raise exception 'Something changed in this conversation while you were writing. Please read it again, then send your answer.' using errcode = '40001'; end if;
    if e.email !~* '^[^@[:space:]<>",;]+@[^@[:space:]<>",;]+\.[a-z]{2,}$' then raise exception 'This person left no working email address, so an answer cannot be sent.' using errcode = '22023'; end if;
    if (select count(*) from private.help_entries h where h.kind = 'answer' and h.at > now() - interval '1 day') >= 150 then
      raise exception '150 answers were sent today, which is the limit for one day. Please go on tomorrow.' using errcode = '42501';
    end if;
  end if;
  insert into private.help_entries (enquiry_id, kind, body, by_uid, by_name) values (p_id, p_kind, v_text, private.app_uid(), private.my_name()) returning id into v_entry;
  if p_kind = 'answer' then
    insert into public.email_queue (kind, source_id, user_id) values ('question_answer', v_entry, p_id);
    update private.help_cases x set handler = coalesce(x.handler, private.app_uid()), handler_name = coalesce(x.handler_name, private.my_name()), first_answer_at = coalesce(x.first_answer_at, now()) where x.enquiry_id = p_id;
    perform set_config('sportech.help_desk', 'on', true);
    update public.enquiries x set status = case when p_close then 'archived' else 'responded' end, updated_at = now() where x.id = p_id;
    perform set_config('sportech.help_desk', '', true);
    if p_close then perform private.desk_event(p_id, 'Closed'); end if;
  end if;
  update private.help_cases x set last_at = clock_timestamp() where x.enquiry_id = p_id;
  return public.monitor_case(p_id);
end $$;

-- p_do: take, give (to p_to), close, open, urgent, normal
create or replace function public.monitor_case_do(p_id text, p_do text, p_to text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries;
  c private.help_cases;
  v_to record;
  v_status text;
begin
  perform private.need_monitor();
  select * into c from private.help_cases x where x.enquiry_id = p_id for update;
  select * into e from public.enquiries x where x.id = p_id for update;
  if c.enquiry_id is null or e.id is null then raise exception 'This message is no longer there.' using errcode = 'P0002'; end if;
  if p_do in ('take', 'give') then
    select * into v_to from private.desk_people() d where d.uid = case when p_do = 'take' then private.app_uid() else p_to end;
    if v_to.uid is null then raise exception 'Please choose somebody of the team.' using errcode = '22023'; end if;
    if c.handler is distinct from v_to.uid then
      update private.help_cases x set handler = v_to.uid, handler_name = v_to.name where x.enquiry_id = p_id;
      perform private.desk_event(p_id, case when v_to.uid = private.app_uid() then 'Took this message' else 'Gave this message to ' || v_to.name end);
      if v_to.uid <> private.app_uid() then perform private.tell_desk(p_id, v_to.uid); end if;
    end if;
    if e.status = 'new' then v_status := 'in_review'; end if;
  elsif p_do = 'close' then
    if e.status <> 'archived' then v_status := 'archived'; perform private.desk_event(p_id, case when c.first_answer_at is null then 'Closed without an answer' else 'Closed' end); end if;
  elsif p_do = 'open' then
    if e.status in ('responded', 'archived') then v_status := 'in_review'; perform private.desk_event(p_id, 'Opened again'); end if;
  elsif p_do in ('urgent', 'normal') then
    if c.urgent is distinct from (p_do = 'urgent') then
      update private.help_cases x set urgent = (p_do = 'urgent') where x.enquiry_id = p_id;
      perform private.desk_event(p_id, case when p_do = 'urgent' then 'Marked as urgent' else 'Marked as not urgent' end);
    end if;
  else
    raise exception 'This cannot be done here.' using errcode = '22023';
  end if;
  if v_status is not null then
    perform set_config('sportech.help_desk', 'on', true);
    update public.enquiries x set status = v_status, updated_at = now() where x.id = p_id;
    perform set_config('sportech.help_desk', '', true);
  end if;
  update private.help_cases x set last_at = clock_timestamp() where x.enquiry_id = p_id;
  return public.monitor_case(p_id);
end $$;

create or replace function public.monitor_ready_answers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body) order by lower(a.title), a.id) from private.help_ready_answers a), '[]'::jsonb);
end $$;

-- No id: a new one. An empty text deletes it.
create or replace function public.monitor_ready_answer_save(p_id uuid, p_title text, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_monitor();
  if btrim(coalesce(p_body, '')) = '' then
    if p_id is null then raise exception 'Please write the answer.' using errcode = '22023'; end if;
    delete from private.help_ready_answers a where a.id = p_id;
  else
    if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Please give it a short name, up to 80 characters.' using errcode = '22023'; end if;
    if char_length(btrim(p_body)) > 3000 then raise exception 'An answer can have up to 3,000 characters.' using errcode = '22023'; end if;
    if p_id is null then
      if (select count(*) from private.help_ready_answers) >= 100 then raise exception 'There are 100 ready answers already. Please delete one first.' using errcode = '22023'; end if;
      insert into private.help_ready_answers (title, body, changed_by) values (btrim(p_title), btrim(p_body), private.app_uid());
    else
      update private.help_ready_answers a set title = btrim(p_title), body = btrim(p_body), changed_by = private.app_uid(), changed_at = now() where a.id = p_id;
    end if;
  end if;
  return public.monitor_ready_answers();
end $$;

-- ---------------------------------------------------------------------
-- The person writes back, with the private link of the email. It shows nothing but the number.
-- ---------------------------------------------------------------------
create or replace function private.case_of_key(p_key text)
returns private.help_cases language sql stable security definer set search_path = '' as $$
  select c from private.help_cases c where char_length(p_key) = 64 and c.reply_key = p_key and (c.closed_at is null or c.closed_at > now() - interval '60 days');
$$;
revoke all on function private.case_of_key(text) from public, anon, authenticated;

create or replace function public.help_case_open(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when (private.case_of_key(p_key)).enquiry_id is not null then jsonb_build_object('number', (private.case_of_key(p_key)).number) end;
$$;

create or replace function public.help_case_write(p_key text, p_text text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c private.help_cases := private.case_of_key(p_key);
  v_text text := btrim(regexp_replace(coalesce(p_text, ''), '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g'));
begin
  if c.enquiry_id is null then raise exception 'This link is too old. Please write a new message in the Help Centre.' using errcode = 'P0002'; end if;
  if char_length(v_text) < 2 or char_length(v_text) > 2000 then raise exception 'Please write between 2 and 2,000 characters.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('sportech_enquiries'));
  if (select count(*) from private.help_entries h where h.enquiry_id = c.enquiry_id and h.kind = 'person' and h.at > now() - interval '1 day') >= 5
     or (select count(*) from private.help_entries h where h.kind = 'person' and h.at > now() - interval '1 day') >= 200 then
    raise exception 'We received many messages today. Please try again tomorrow.' using errcode = '42501';
  end if;
  insert into private.help_entries (enquiry_id, kind, body) values (c.enquiry_id, 'person', v_text);
  perform set_config('sportech.help_desk', 'on', true);
  update public.enquiries x set status = case when c.handler is null then 'new' else 'in_review' end, updated_at = now() where x.id = c.enquiry_id;
  perform set_config('sportech.help_desk', '', true);
  update private.help_cases x set last_at = clock_timestamp() where x.enquiry_id = c.enquiry_id;
  perform private.tell_desk(c.enquiry_id, (select d.uid from private.desk_people() d where d.uid = c.handler));
  return jsonb_build_object('number', c.number);
end $$;

revoke all on function public.monitor_cases(text), public.monitor_case(text), public.monitor_case_write(text, text, text, timestamptz, boolean), public.monitor_case_do(text, text, text),
  public.monitor_ready_answers(), public.monitor_ready_answer_save(uuid, text, text), public.help_case_open(text), public.help_case_write(text, text) from public, anon;
grant execute on function public.monitor_cases(text), public.monitor_case(text), public.monitor_case_write(text, text, text, timestamptz, boolean), public.monitor_case_do(text, text, text),
  public.monitor_ready_answers(), public.monitor_ready_answer_save(uuid, text, text) to authenticated;
grant execute on function public.help_case_open(text), public.help_case_write(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- The emails: as before, with the answers of the help desk and the alerts of its team.
-- ---------------------------------------------------------------------
alter table public.email_queue drop constraint email_queue_kind_check;
alter table public.email_queue add constraint email_queue_kind_check check (kind in (
  'order_placed', 'order_paid', 'order_confirmed', 'order_processing', 'order_dispatched',
  'order_delivered', 'order_cancelled', 'course_requested', 'course_opened',
  'owner_order', 'owner_course',
  'parent_ask', 'parent_approved', 'parent_refused', 'owner_parent',
  'parent_renew', 'parent_closed', 'parent_grown', 'child_grown',
  'owner_question', 'question_received',
  'fitness_paid', 'fitness_given', 'fitness_refunded', 'owner_fitness',
  'fitness_waiting', 'fitness_approved', 'fitness_returned',
  'question_answer', 'desk_alert'));

create or replace function public.email_queue_take(p_limit integer default 10)
returns table (id text, kind text, to_email text, details jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.email_queue;
  v_email text;
  v_details jsonb;
  v_room integer;
begin
  delete from public.email_queue e where e.created_at < now() - interval '90 days';
  perform private.clean_parent_requests();
  -- Old news is not sent late, e.g. after the email password was missing for some days.
  update public.email_queue e set status = 'skipped', last_error = 'too old'
   where e.status in ('waiting', 'sending') and e.created_at < now() - interval '2 days';
  update public.email_queue e set status = 'failed'
   where e.status = 'sending' and e.attempts >= 5 and e.next_try_at <= now();

  -- Gmail allows about 500 emails a day, shared with the sign-in emails: keep room for those.
  select 300 - count(*) into v_room from public.email_queue e where e.sent_at > now() - interval '1 day';

  for q in
    select * from public.email_queue e
     where e.status in ('waiting', 'sending') and e.next_try_at <= now() and e.attempts < 5
     order by e.created_at, e.id
     limit greatest(0, least(p_limit, 20, v_room))
     for update skip locked
  loop
    v_email := null;
    v_details := null;
    if q.kind like 'parent\_%' or q.kind in ('owner_parent', 'child_grown') then
      select jsonb_build_object('parentName', coalesce(r.parent_name, ''), 'childName', coalesce(r.child_name, ''),
                                'childEmail', coalesce(r.child_email, ''), 'closeReason', coalesce(r.close_reason, ''),
                                'validUntil', r.valid_until, 'deleteOn', r.closed_at + interval '30 days'),
             case when q.kind like 'parent\_%' then r.parent_email
                  when q.kind = 'child_grown' then (select u.email from auth.users u where u.id = r.child_user_id) end
        into v_details, v_email
        from public.parent_requests r where r.id = q.source_id;
    elsif q.kind in ('owner_question', 'question_received') then
      -- The confirmation holds nothing that the visitor wrote. A safety concern is read only in the
      -- admin pages, so the email to Sportech says only that one is waiting.
      select case
               when q.kind = 'question_received' then '{}'::jsonb
               when e.subject ilike 'Help: Safety and privacy%' then jsonb_build_object('safety', true)
               else jsonb_build_object('name', e.name, 'email', e.email, 'phone', coalesce(e.phone, ''),
                                       'subject', coalesce(e.subject, ''), 'message', e.message)
             end || case when q.kind = 'owner_question' and (
                      select count(*) from public.email_queue b
                       where b.kind = 'owner_question' and b.created_at > q.created_at - interval '1 day'
                         and b.created_at <= q.created_at) >= 30
                    then jsonb_build_object('lastToday', true) else '{}'::jsonb end,
             case when q.kind = 'question_received' then e.email end
        into v_details, v_email
        from public.enquiries e where e.id = q.source_id;
    elsif q.kind = 'question_answer' then
      -- One answer of the help desk: source_id is the answer, user_id the message it belongs to.
      select jsonb_build_object('answer', h.body, 'number', c.number, 'writeBack', c.reply_key,
                                'name', case when private.is_child_email(e.email) then '' else e.name end), e.email
        into v_details, v_email
        from private.help_entries h join private.help_cases c on c.enquiry_id = h.enquiry_id join public.enquiries e on e.id = h.enquiry_id
       where h.id = q.source_id and h.kind = 'answer';
    elsif q.kind = 'desk_alert' then
      -- Not a word of the message, and nothing at all when it was answered in the meantime.
      select jsonb_build_object('number', c.number, 'urgent', c.urgent, 'yours', c.handler is not distinct from q.user_id)
        into v_details
        from private.help_cases c join public.enquiries e on e.id = c.enquiry_id
       where c.enquiry_id = q.source_id and e.status in ('new', 'in_review');
    elsif q.kind in ('fitness_paid', 'fitness_refunded', 'owner_fitness') then
      -- The id of the payment. childName: the child of the person who paid, never sent to anyone else.
      select jsonb_build_object('programmeId', substr(y.target_id, 38), 'programme', coalesce(p.name, replace(y.description, 'Sportech Fitness programme: ', '')),
                                'amountUgx', y.amount, 'test', y.provider_mode <> 'live', 'refundNeeded', y.paid_after_cancel,
                                'name', coalesce(b.display_name, ''))
             || case when q.kind <> 'owner_fitness' then jsonb_build_object('childName', (
                  select r.child_name from public.parent_requests r
                   where r.parent_user_id = b.id and r.child_user_id::text = left(y.target_id, 36) limit 1)) else '{}'::jsonb end
        into v_details
        from public.payments y
        left join public.profiles b on b.app_uid = y.user_id
        left join public.fitness_programmes p on p.id::text = substr(y.target_id, 38)
       where y.id = q.source_id and (q.kind <> 'fitness_refunded' or y.status = 'refunded');
    elsif q.kind = 'fitness_given' then
      select jsonb_build_object('programmeId', p.id, 'programme', p.name, 'name', coalesce(b.display_name, ''))
        into v_details
        from public.fitness_access a
        join public.fitness_programmes p on p.id = a.programme_id
        left join public.profiles b on b.id = a.user_id
       where a.id::text = q.source_id;
    elsif q.kind in ('fitness_waiting', 'fitness_approved', 'fitness_returned') then
      -- '<programme id>' or '<programme id>_<checker>'. Only when it is still so: old news is not sent.
      select jsonb_build_object('programmeId', p.id, 'programme', p.name, 'checkedBy', coalesce(p.checked_by_name, ''),
                                'note', case when q.kind = 'fitness_returned' then coalesce(p.check_note, '') else '' end)
        into v_details
        from public.fitness_programmes p
       where p.id::text = left(q.source_id, 36) and p.status = substr(q.kind, 9);
    elsif q.kind like 'order\_%' or q.kind = 'owner_order' then
      select jsonb_build_object(
          'orderNumber', o.order_number, 'customerName', o.customer_name, 'customerPhone', o.customer_phone,
          'items', o.items::jsonb, 'subtotal', o.subtotal, 'deliveryFee', o.delivery_fee,
          'totalAmount', o.total_amount, 'fulfillmentType', o.fulfillment_type,
          'deliveryAddress', o.delivery_address, 'district', o.district,
          'pickupLocationName', o.pickup_location_name, 'pickupLocationAddress', o.pickup_location_address,
          'paid', o.payment_status in ('paid', 'refunded'))
        into v_details
        from public.orders o where o.id = q.source_id;
    else
      v_details := private.course_email_details(q.source_id, q.kind);
    end if;

    if q.kind not like 'owner\_%' and q.kind not like 'parent\_%' and q.kind not in ('child_grown', 'question_received', 'question_answer') then
      select u.email into v_email
        from public.profiles p join auth.users u on u.id = p.id
       where p.app_uid = q.user_id and u.email_confirmed_at is not null;
    end if;

    if v_details is null or (q.kind not like 'owner\_%' and v_email is null) then
      update public.email_queue e set status = 'skipped',
             last_error = case when v_details is null then 'no longer needed or not found' else 'no confirmed email' end
       where e.id = q.id;
      continue;
    end if;
    -- If the server stops half-way, the email is tried again after 10 minutes.
    update public.email_queue e
       set status = 'sending', attempts = e.attempts + 1, next_try_at = now() + interval '10 minutes'
     where e.id = q.id;
    id := q.id; kind := q.kind; to_email := v_email; details := v_details;
    return next;
  end loop;
end;
$$;

-- As before; only the messages changed: a message waits until it is answered, and the urgent ones are counted.
create or replace function public.monitor_today()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_midnight timestamptz := date_trunc('day', now() at time zone 'Africa/Kampala') at time zone 'Africa/Kampala';
begin
  if not private.is_monitor() then raise exception 'Only the monitoring team can open this.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'at', now(),
    'errors', (select jsonb_build_object(
        'open', count(*) filter (where e.status <> 'done'),
        'serious', count(*) filter (where e.status <> 'done' and e.severity = 'error'),
        'today', count(*) filter (where e.created_at >= v_midnight))
      from public.error_reports e),
    'messages', (select jsonb_build_object(
        'waiting', count(*),
        'urgent', count(*) filter (where c.urgent),
        'late', count(*) filter (where not c.urgent and private.working_days_after(c.waiting_since, 2) < now()),
        'oldest', min(c.waiting_since))
      from public.enquiries q join private.help_cases c on c.enquiry_id = q.id where q.status in ('new', 'in_review')),
    'questions', (select jsonb_build_object(
        'waiting', count(*),
        'late', count(*) filter (where private.working_days_after(i.created_at, 2) < now()),
        'oldest', min(i.created_at))
      from public.course_interactions i where i.status = 'open' and i.type is distinct from 'praise'),
    'parents', (select jsonb_build_object(
        'waiting', count(*),
        'late', count(*) filter (where private.working_days_after(coalesce(r.consented_at, r.created_at), 2) < now()),
        'oldest', min(coalesce(r.consented_at, r.created_at)))
      from public.parent_requests r where r.status = 'waiting'),
    'payments', (select jsonb_build_object(
        'stuck', count(*) filter (where p.status = 'pending' and p.created_at < now() - interval '1 hour' and p.created_at > now() - interval '7 days'),
        'failed', count(*) filter (where p.status = 'failed' and p.created_at >= now() - interval '1 day'),
        'refunds', count(*) filter (where p.status = 'refund_requested'))
      from public.payments p),
    'emails', (select jsonb_build_object(
        'stuck', count(*) filter (where m.status in ('waiting', 'sending') and m.created_at < now() - interval '30 minutes'),
        'failed', count(*) filter (where m.status = 'failed' and m.created_at >= now() - interval '1 day'))
      from public.email_queue m),
    'people', jsonb_build_object(
      'total', (select count(*) from public.profiles p where p.status is distinct from 'deleted'),
      'joined', (select count(*) from private.people_log l where l.kind = 'joined' and l.happened_at >= v_midnight),
      'left', (select count(*) from private.people_log l where l.kind = 'left' and l.happened_at >= v_midnight))
  );
end $$;
