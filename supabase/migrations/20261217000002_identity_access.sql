-- =====================================================================
-- Identity, roles and access helpers
-- Firestore: users, admins, educators, educator_usernames
-- =====================================================================

-- ---------------------------------------------------------------------
-- Super administrators (replaces the e-mail hard-coded in firestore.rules)
-- Not exposed through the API. Managed with SQL by the project owner.
-- ---------------------------------------------------------------------
create table private.super_admin_emails (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- Same address as src/utils/rbac.ts SUPER_ADMIN_EMAIL (already public in the code).
insert into private.super_admin_emails (email) values ('sportechinnovationsug@gmail.com');

-- ---------------------------------------------------------------------
-- profiles  (Firestore: users/{uid})
-- id      = Supabase Auth user id (uuid)
-- app_uid = the id the application uses everywhere (UserProfile.uid).
--           Migrated users keep their Firebase uid here, so every
--           userId / customerId / enrolment id and every certificate
--           fingerprint created before the migration stays valid.
--           New users get their Supabase uuid as text.
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  app_uid text not null unique check (private.is_valid_id(app_uid)),
  legacy_firebase_uid text unique,
  display_name text check (char_length(display_name) <= 120),
  email text check (char_length(email) <= 120),
  username text,
  phone_number text,
  role text not null default 'learner'
    check (role in ('learner', 'instructor', 'admin', 'educator', 'revoked')),
  admin_tier text check (admin_tier in ('super_admin', 'admin')),
  service_id text,
  target_service text,
  registered_services text[],
  admin_service text,
  learner_categories text,
  bio text,
  photo_url text,
  title text,
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  assigned_services text[],
  assigned_platforms text[],
  registered_platforms text[],
  default_delivery_address text,
  district text,
  primary_sport text,
  last_learning_session jsonb,
  created_by_admin text,
  deleted_at timestamptz,
  deleted_by text,
  status text check (status in ('active', 'suspended', 'deleted')),
  mfa_enrolled boolean,
  password_changed_at timestamptz,
  last_security_sign_in_at timestamptz,
  email_verified boolean,
  email_verification_sent_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index profiles_email_idx on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------
-- admins (Firestore: admins/{uid}); id = app_uid of the admin
-- ---------------------------------------------------------------------
create table public.admins (
  id text primary key check (private.is_valid_id(id)),
  uid text,
  email text not null check (char_length(email) <= 150),
  display_name text,
  title text,
  admin_tier text check (admin_tier in ('super_admin', 'admin')),
  status text check (status in ('active', 'suspended')),
  assigned_services text[],
  assigned_platforms text[],
  created_by text,
  created_by_uid text,
  granted_at timestamptz,
  credentials_sent_at timestamptz,
  credentials_sent_to text,
  credentials_sent_by text,
  credentials_sent_channel text
    check (credentials_sent_channel in ('firebase_email', 'email_client', 'gmail_web', 'manual_share')),
  mfa_enrolled boolean,
  password_reset_requested_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------
-- educators (Firestore: educators/{uid}); id = app_uid of the educator
-- ---------------------------------------------------------------------
create table public.educators (
  id text primary key check (private.is_valid_id(id)),
  uid text,
  username text,
  email text check (char_length(email) <= 120),
  display_name text check (char_length(display_name) <= 120),
  title text,
  assigned_services text[],
  status text check (status in ('active', 'suspended', 'deleted')),
  mfa_enrolled boolean,
  password_reset_requested_at timestamptz,
  created_by text,
  credentials_sent_at timestamptz,
  credentials_sent_to text,
  credentials_sent_by text,
  credentials_sent_channel text,
  created_at timestamptz default now(),
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------
-- educator_usernames (Firestore: educator_usernames/{username})
-- Public lookup by username only through resolve_educator_username().
-- ---------------------------------------------------------------------
create table public.educator_usernames (
  username text primary key check (username ~ '^[a-z0-9_.-]{3,40}$'),
  email text not null check (char_length(email) between 1 and 120),
  uid text not null check (private.is_valid_id(uid)),
  display_name text check (char_length(display_name) <= 120),
  status text not null check (status in ('active', 'suspended')),
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- Access helper functions (mirror the helpers at the top of firestore.rules)
-- SECURITY DEFINER so they can read role tables without recursive RLS.
-- =====================================================================

-- The application user id of the caller (Firestore request.auth.uid).
create or replace function private.app_uid()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.app_uid from public.profiles p where p.id = auth.uid()),
    auth.uid()::text
  );
$$;

create or replace function private.is_signed_in()
returns boolean
language sql
stable
set search_path = ''
as $$ select auth.uid() is not null; $$;

create or replace function private.is_email_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.email_confirmed_at is not null from auth.users u where u.id = auth.uid()),
    false
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and private.is_email_verified()
     and exists (
       select 1 from private.super_admin_emails s
       where s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
     );
$$;

create or replace function private.is_not_suspended()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (coalesce(p.status, '') in ('suspended', 'deleted') or p.role = 'revoked')
  );
$$;

create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin() or (
    auth.uid() is not null
    and private.is_not_suspended()
    and exists (
      select 1 from public.admins a
      where a.id = private.app_uid()
        and (a.status is null or a.status = 'active')
    )
  );
$$;

-- PARITY GAP (S1-06): an admin with no assigned_platforms is treated as an
-- Education admin, exactly as firestore.rules adminHasPlatform() does today.
create or replace function private.admin_has_platform(p_platform text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin() or (
    private.is_active_admin() and exists (
      select 1 from public.admins a
      where a.id = private.app_uid()
        and case
              when a.assigned_platforms is null or cardinality(a.assigned_platforms) = 0
                then p_platform = 'sportech-education'
              else 'all' = any (a.assigned_platforms) or p_platform = any (a.assigned_platforms)
            end
    )
  );
$$;

create or replace function private.is_education_admin()
returns boolean language sql stable set search_path = ''
as $$ select private.admin_has_platform('sportech-education'); $$;

create or replace function private.is_innovations_admin()
returns boolean language sql stable set search_path = ''
as $$ select private.admin_has_platform('sportech-innovations'); $$;

create or replace function private.is_podcast_admin()
returns boolean language sql stable set search_path = ''
as $$ select private.admin_has_platform('sportech-podcast'); $$;

create or replace function private.is_shop_admin()
returns boolean language sql stable set search_path = ''
as $$ select private.admin_has_platform('sportech-shop'); $$;

create or replace function private.admin_has_all_education_services()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin() or (
    private.is_education_admin() and exists (
      select 1 from public.admins a
      where a.id = private.app_uid()
        and (a.assigned_services is null
             or cardinality(a.assigned_services) = 0
             or 'all' = any (a.assigned_services))
    )
  );
$$;

create or replace function private.admin_has_education_service(p_service text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.admin_has_all_education_services() or (
    p_service is not null
    and private.is_education_admin()
    and exists (
      select 1 from public.admins a
      where a.id = private.app_uid() and p_service = any (a.assigned_services)
    )
  );
$$;

create or replace function private.is_educator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and private.is_not_suspended()
     and exists (
       select 1 from public.educators e
       where e.id = private.app_uid()
         and (e.status is null or e.status not in ('suspended', 'deleted'))
     );
$$;

create or replace function private.educator_has_service(p_service text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_service is not null and private.is_educator() and exists (
    select 1 from public.educators e
    where e.id = private.app_uid()
      and (e.assigned_services is null
           or 'all' = any (e.assigned_services)
           or p_service = any (e.assigned_services))
  );
$$;

-- =====================================================================
-- RLS: profiles
-- =====================================================================
alter table public.profiles enable row level security;

-- Owner, Education admins, and educators (learner profiles only).
-- PARITY GAP (S1-08 / S2-12): educators and Education admins can read
-- every learner profile, including Shop customers' delivery details.
create policy profiles_select on public.profiles for select
  using (
    id = (select auth.uid())
    or (select private.is_education_admin())
    or ((select private.is_educator()) and role = 'learner')
  );

create policy profiles_insert on public.profiles for insert
  with check (
    (select private.is_super_admin())
    or (
      (select private.is_education_admin())
      and role in ('educator', 'revoked')
      and admin_tier is null
      and assigned_platforms is null
    )
    or (
      id = (select auth.uid())
      and app_uid = (select auth.uid())::text
      and legacy_firebase_uid is null
      and email is not null
      and admin_tier is null
      and assigned_platforms is null
      and assigned_services is null
      and admin_service is null
      and created_by_admin is null
      and (status is null or status = 'active')
      and (email_verified is null or email_verified = (select private.is_email_verified()))
      and (role = 'learner' or (role = 'educator' and (select private.is_educator())))
    )
  );

create policy profiles_update on public.profiles for update
  using (
    (select private.is_super_admin())
    or (select private.is_education_admin())
    or (id = (select auth.uid()) and (select private.is_not_suspended()))
  )
  with check (true); -- field-level rules enforced by guard_profile_update()

create policy profiles_delete on public.profiles for delete
  using (
    (select private.is_super_admin())
    or (id = (select auth.uid()) and (select private.is_not_suspended()))
  );

create or replace function private.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_ok boolean := false;
  self_ok boolean := false;
begin
  if private.is_trusted_backend() or private.is_super_admin() then
    return new;
  end if;

  if new.id <> old.id or new.app_uid <> old.app_uid
     or new.legacy_firebase_uid is distinct from old.legacy_firebase_uid then
    perform private.deny('Profile identity fields cannot be changed.');
  end if;

  -- Education admin path (firestore.rules users.update, branch 2)
  admin_ok := private.is_education_admin()
    and old.role <> 'admin'
    and coalesce(old.admin_tier, '') <> 'super_admin'
    and (new.role = old.role or (new.role = 'revoked' and new.status = 'deleted'))
    and new.admin_tier is null
    and new.assigned_platforms is null;

  -- Self-service path (branch 3): privileged fields are frozen
  self_ok := old.id = auth.uid()
    and new.email is not distinct from old.email
    and (new.role = old.role or (old.role is null and new.role = 'learner'))
    and new.admin_tier is not distinct from old.admin_tier
    and (new.status is not distinct from old.status or (old.status is null and new.status = 'active'))
    and new.assigned_platforms is not distinct from old.assigned_platforms
    and new.assigned_services is not distinct from old.assigned_services
    and new.admin_service is not distinct from old.admin_service
    and new.created_by_admin is not distinct from old.created_by_admin
    and (new.email_verified is not distinct from old.email_verified
         or new.email_verified = private.is_email_verified());

  if not (admin_ok or self_ok) then
    perform private.deny('You do not have permission to change these profile fields.');
  end if;
  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function private.guard_profile_update();

-- =====================================================================
-- RLS: admins
-- =====================================================================
alter table public.admins enable row level security;

create policy admins_select on public.admins for select
  using (id = (select private.app_uid()) or (select private.is_super_admin()));

create policy admins_insert on public.admins for insert
  with check ((select private.is_super_admin()));

create policy admins_update on public.admins for update
  using (
    (select private.is_super_admin())
    or (id = (select private.app_uid()) and (select private.is_active_admin()))
  )
  with check (true);

create policy admins_delete on public.admins for delete
  using ((select private.is_super_admin()) and id <> (select private.app_uid()));

-- An admin may only update their own mfa_enrolled / updated_at.
create or replace function private.guard_admin_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_backend() or private.is_super_admin() then
    return new;
  end if;
  if (to_jsonb(new) - 'mfa_enrolled' - 'updated_at') is distinct from
     (to_jsonb(old) - 'mfa_enrolled' - 'updated_at') then
    perform private.deny('Admins can only update their own MFA enrolment status.');
  end if;
  return new;
end;
$$;

create trigger admins_guard_update
  before update on public.admins
  for each row execute function private.guard_admin_update();

-- =====================================================================
-- RLS: educators
-- =====================================================================
alter table public.educators enable row level security;

create policy educators_select on public.educators for select
  using (
    (select private.is_education_admin())
    or (select private.is_educator())
    or id = (select private.app_uid())
  );

-- Admins with all academies may assign any; scoped admins exactly one of theirs.
create policy educators_insert on public.educators for insert
  with check (
    (select private.is_education_admin())
    and (
      (select private.admin_has_all_education_services())
      or (cardinality(assigned_services) = 1
          and private.admin_has_education_service(assigned_services[1]))
    )
  );

create policy educators_update on public.educators for update
  using ((select private.is_education_admin()))
  with check (
    (select private.admin_has_all_education_services())
    or (cardinality(assigned_services) = 1
        and private.admin_has_education_service(assigned_services[1]))
  );

create policy educators_delete on public.educators for delete
  using (
    (select private.is_education_admin())
    or (id = (select private.app_uid()) and (select private.is_not_suspended()))
  );

-- =====================================================================
-- RLS: educator_usernames (no public listing; lookup via RPC)
-- =====================================================================
alter table public.educator_usernames enable row level security;

create policy educator_usernames_select on public.educator_usernames for select
  using ((select private.is_education_admin()) or uid = (select private.app_uid()));

create policy educator_usernames_write on public.educator_usernames for insert
  with check ((select private.is_education_admin()));

create policy educator_usernames_update on public.educator_usernames for update
  using ((select private.is_education_admin()))
  with check ((select private.is_education_admin()));

create policy educator_usernames_delete on public.educator_usernames for delete
  using (
    (select private.is_education_admin())
    or (uid = (select private.app_uid()) and (select private.is_not_suspended()))
  );

-- Username sign-in: the login form resolves a username to an e-mail before
-- signing in (same as Firestore get on educator_usernames/{username}).
create or replace function public.resolve_educator_username(p_username text)
returns table (username text, email text, uid text, display_name text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.username, u.email, u.uid, u.display_name, u.status
  from public.educator_usernames u
  where u.username = lower(trim(p_username))
    and p_username ~* '^[a-z0-9_.-]{3,40}$';
$$;

grant execute on function public.resolve_educator_username(text) to anon, authenticated;
grant execute on all functions in schema private to anon, authenticated, service_role;
