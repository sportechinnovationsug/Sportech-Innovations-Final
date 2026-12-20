-- Task 8.6: Podcast sponsorships, billed by invoice (not through Pesapal).
-- A Podcast admin records a sponsor, which episodes it covers (all, one
-- category, or chosen episodes), the dates, the agreed price and whether the
-- invoice is paid. Visitors only ever see the public part (name, logo,
-- website) of sponsorships that are switched on and running today.

create table if not exists public.podcast_sponsorships (
  id text primary key default gen_random_uuid()::text,
  sponsor_name text not null check (char_length(btrim(sponsor_name)) between 2 and 120),
  logo_url text check (logo_url is null or (char_length(logo_url) <= 400000
                       and (logo_url like 'https://%' or logo_url like 'data:image/%'))),
  website_url text check (website_url is null or (char_length(website_url) <= 500
                          and website_url ~* '^https?://[^\s]+$')),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_email text check (contact_email is null or (char_length(contact_email) <= 254
                            and contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 40),
  scope text not null default 'all' check (scope in ('all', 'category', 'episodes')),
  category text check (category is null or category in ('tech', 'sports', 'sports_tech')),
  episode_ids text[] not null default '{}',
  starts_on date not null,
  ends_on date not null,
  price numeric(14, 2) not null default 0 check (price >= 0),
  currency text not null default 'UGX' check (currency in ('UGX', 'USD')),
  invoice_number text unique check (invoice_number is null or char_length(invoice_number) <= 40),
  invoice_status text not null default 'unpaid' check (invoice_status in ('unpaid', 'paid')),
  paid_at timestamptz,
  paid_by text,
  notes text check (notes is null or char_length(notes) <= 1000),
  is_active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check (scope <> 'category' or category is not null),
  check (scope <> 'episodes' or cardinality(episode_ids) between 1 and 200)
);

create index if not exists podcast_sponsorships_dates_idx
  on public.podcast_sponsorships (starts_on, ends_on) where is_active;

alter table public.podcast_sponsorships enable row level security;
grant select, insert, update, delete on public.podcast_sponsorships to authenticated;
grant all on public.podcast_sponsorships to service_role;

create policy podcast_sponsorships_select on public.podcast_sponsorships for select
  using ((select private.is_podcast_admin()));
create policy podcast_sponsorships_insert on public.podcast_sponsorships for insert
  with check ((select private.is_podcast_admin()));
create policy podcast_sponsorships_update on public.podcast_sponsorships for update
  using ((select private.is_podcast_admin()))
  with check ((select private.is_podcast_admin()));
create policy podcast_sponsorships_delete on public.podcast_sponsorships for delete
  using ((select private.is_podcast_admin()));

create or replace function private.guard_podcast_sponsorship()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.sponsor_name := btrim(new.sponsor_name);
  if new.scope <> 'category' then new.category := null; end if;
  if new.scope <> 'episodes' then new.episode_ids := '{}'; end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := private.app_uid();
    if new.invoice_number is null or btrim(new.invoice_number) = '' then
      new.invoice_number := 'SPN-' || to_char(now(), 'YYMMDD') || '-' ||
                            upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    end if;
    if new.invoice_status = 'paid' then
      new.paid_at := now();
      new.paid_by := private.app_uid();
    else
      new.paid_at := null;
      new.paid_by := null;
    end if;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    if new.invoice_number is null or btrim(new.invoice_number) = '' then
      new.invoice_number := old.invoice_number;
    end if;
    if new.invoice_status is distinct from old.invoice_status then
      if new.invoice_status = 'paid' then
        new.paid_at := now();
        new.paid_by := private.app_uid();
      else
        new.paid_at := null;
        new.paid_by := null;
      end if;
    else
      new.paid_at := old.paid_at;
      new.paid_by := old.paid_by;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists podcast_sponsorships_guard on public.podcast_sponsorships;
create trigger podcast_sponsorships_guard
  before insert or update on public.podcast_sponsorships
  for each row execute function private.guard_podcast_sponsorship();

-- The public part only, for sponsorships switched on and running today
-- (Kampala date). No contact details, prices or invoice information.
create or replace function public.active_podcast_sponsors()
returns table (
  id text, sponsor_name text, logo_url text, website_url text,
  scope text, category text, episode_ids text[])
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.sponsor_name, s.logo_url, s.website_url, s.scope, s.category, s.episode_ids
    from public.podcast_sponsorships s
   where s.is_active
     and (now() at time zone 'Africa/Kampala')::date between s.starts_on and s.ends_on
   order by s.starts_on desc, s.created_at desc
   limit 100;
$$;
revoke all on function public.active_podcast_sponsors() from public;
grant execute on function public.active_podcast_sponsors() to anon, authenticated;
