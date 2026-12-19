-- Task 7.5: the footer "updates" sign-up forms are really saved.
--
-- Visitors and members leave their email for one service's updates. They can only
-- add themselves through public.subscribe_to_updates (never read the list). Each
-- service's admins see and remove their own service's sign-ups; the super admin sees
-- all. No emails are sent yet.

create table if not exists public.updates_signups (
  id text primary key default private.gen_id() check (private.is_valid_id(id)),
  email text not null check (char_length(email) between 6 and 254
    and email = lower(email)
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'),
  service text not null check (service in ('education', 'podcast', 'shop', 'innovations')),
  user_id text check (char_length(user_id) <= 128),
  created_at timestamptz not null default now(),
  unique (email, service)
);

create index if not exists updates_signups_service_idx on public.updates_signups (service, created_at desc);

alter table public.updates_signups enable row level security;

create or replace function private.can_admin_updates_signups(p_service text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
    or (p_service = 'education' and private.is_education_admin())
    or (p_service = 'podcast' and private.is_podcast_admin())
    or (p_service = 'shop' and private.is_shop_admin())
    or (p_service = 'innovations' and private.is_innovations_admin());
$$;

grant execute on function private.can_admin_updates_signups(text) to anon, authenticated;

drop policy if exists updates_signups_select on public.updates_signups;
create policy updates_signups_select on public.updates_signups for select
  using (private.can_admin_updates_signups(service));

drop policy if exists updates_signups_delete on public.updates_signups;
create policy updates_signups_delete on public.updates_signups for delete
  using (private.can_admin_updates_signups(service));
-- No insert or update policy: people sign up only through the function below.

revoke all on public.updates_signups from anon, authenticated;
grant select, delete on public.updates_signups to authenticated;

-- Adds an email to one service's updates list. Says nothing about whether it was
-- already there, so the list cannot be probed.
create or replace function public.subscribe_to_updates(p_email text, p_service text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned text := lower(trim(coalesce(p_email, '')));
begin
  if p_service is null or p_service not in ('education', 'podcast', 'shop', 'innovations') then
    perform private.deny('Unknown Sportech service.');
  end if;
  if char_length(cleaned) not between 6 and 254
     or cleaned !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    perform private.deny('Please enter a valid email address.');
  end if;
  insert into public.updates_signups (email, service, user_id)
  values (cleaned, p_service, nullif(private.app_uid(), ''))
  on conflict (email, service) do nothing;
end;
$$;

revoke all on function public.subscribe_to_updates(text, text) from public;
grant execute on function public.subscribe_to_updates(text, text) to anon, authenticated;
