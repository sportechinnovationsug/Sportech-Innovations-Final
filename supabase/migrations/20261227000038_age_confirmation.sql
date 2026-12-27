-- =====================================================================
-- Task 10.5a (parent consent, step 1): everyone confirms their age.
--
-- * Accounts are for people aged 18 and over until parent consent (step 2) exists.
-- * The date of birth is checked and then forgotten. Only "this person confirmed being 18 or
--   over" and the time are kept.
-- * New people answer in the sign-up form; the answer travels with the account. Everyone
--   else is asked once after signing in (confirm_my_age).
-- * Until a person has confirmed, the database refuses the things people do with an account:
--   enrolling, ordering, paying, handing in work and writing in chats. Not only the screens.

create table public.age_confirmations (
  user_id uuid primary key references auth.users (id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  rule text not null default '18+'
);
alter table public.age_confirmations enable row level security;
revoke all on public.age_confirmations from public, anon, authenticated;
grant select on public.age_confirmations to authenticated;
grant all on public.age_confirmations to service_role;
create policy age_confirmations_select on public.age_confirmations for select
  using (user_id = (select auth.uid()) or (select private.is_super_admin()));
-- No insert, update or delete policy: only confirm_my_age() below writes here.

create or replace function private.age_confirmed(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.age_confirmations a where a.user_id = p_user)
      or exists (select 1 from auth.users u
                  where u.id = p_user and u.raw_user_meta_data -> 'sportech_signup' ->> 'adult' = 'yes');
$$;
revoke all on function private.age_confirmed(uuid) from public, anon, authenticated;

-- For the app: has the signed-in person confirmed?
create or replace function public.my_age_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and private.age_confirmed(auth.uid());
$$;
revoke all on function public.my_age_confirmed() from public, anon;
grant execute on function public.my_age_confirmed() to authenticated;

-- Checks a date of birth and records only the outcome. Returns 'adult' or 'minor';
-- nothing is stored about a minor.
create or replace function public.confirm_my_age(p_birth_date date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Kampala')::date;
begin
  if auth.uid() is null then
    perform private.deny('Please sign in first.');
  end if;
  if p_birth_date is null or p_birth_date > v_today or p_birth_date < v_today - interval '120 years' then
    raise exception 'Please check your date of birth.' using errcode = '22023';
  end if;
  if p_birth_date > v_today - interval '18 years' then
    return 'minor';
  end if;
  insert into public.age_confirmations (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  return 'adult';
end;
$$;
revoke all on function public.confirm_my_age(date) from public, anon;
grant execute on function public.confirm_my_age(date) to authenticated;

-- The person acting must have confirmed their age. The server and migrations are let through.
create or replace function private.require_confirmed_age()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.age_confirmed(auth.uid()) then
    perform private.deny('Please confirm your age first. Reload the page and answer the question about your date of birth.');
  end if;
  return new;
end;
$$;
revoke all on function private.require_confirmed_age() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'enrolments', 'orders', 'submissions', 'progress', 'course_suggestions',
    'live_session_messages', 'live_session_participants', 'live_session_rtc_peers',
    'sportech_talk_messages', 'podcast_topic_proposals'
  ] loop
    execute format(
      'create trigger a_require_confirmed_age before insert on public.%I for each row execute function private.require_confirmed_age()', t);
  end loop;
end;
$$;

-- Payments are started by the server for a person, so the payer is checked instead.
create or replace function private.require_payer_age()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.app_uid = new.user_id and private.age_confirmed(p.id)) then
    perform private.deny('Please confirm your age first. Reload the page and answer the question about your date of birth.');
  end if;
  return new;
end;
$$;
revoke all on function private.require_payer_age() from public, anon, authenticated;
create trigger a_require_payer_age before insert on public.payments
  for each row execute function private.require_payer_age();
