-- =====================================================================
-- Task 10.1y: the email on a profile always matches the sign-in email.
--
-- profiles.email is a copy, kept so that admins can see and search it. The
-- real address is the one in Supabase Auth. The app wrote the copy itself, so
-- the two could differ. Now the database fills it in:
--
-- 1. When a profile is created, or its email is written, the value sent by the
--    app is replaced with the person's sign-in email. Nothing is refused, so
--    sign-up and the admin screens keep working unchanged.
-- 2. When a sign-in email changes, the profile copy follows.
--
-- The contact address on an educator's own record (educators.email) is separate
-- and is not changed by this.

create or replace function private.set_profile_email_from_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email := (select u.email from auth.users u where u.id = new.id);
  return new;
end;
$$;
revoke all on function private.set_profile_email_from_sign_in() from public;

-- Triggers run in name order: this one runs before profiles_guard_update, so the
-- guard compares the corrected email.
create trigger profiles_email_from_sign_in
  before insert or update of email, id on public.profiles
  for each row execute function private.set_profile_email_from_sign_in();

create or replace function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return null;
end;
$$;
revoke all on function private.sync_profile_email() from public;

create trigger sync_profile_email
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- Correct any existing copy that differs (none did when this was written).
update public.profiles p
   set email = u.email
  from auth.users u
 where u.id = p.id and p.email is distinct from u.email;
