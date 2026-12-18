-- =====================================================================
-- Account self-service (sign-in step of the Supabase switch)
-- ---------------------------------------------------------------------
-- Firebase let a signed-in user delete their own account from the
-- browser (deleteUser). Supabase only allows that with the secret key,
-- so this function does it on the server for the caller only.
-- The app asks for the password / recent Google sign-in before calling it,
-- exactly as before. Deleting the auth user removes the profile row too
-- (profiles.id references auth.users with ON DELETE CASCADE).
-- =====================================================================

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if (select private.is_super_admin()) then
    -- Parity with the app: the platform owner account is never self-deleted.
    raise exception 'The platform owner account cannot be deleted.' using errcode = '42501';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
