-- =====================================================================
-- Sportech Innovations: Supabase foundation
-- ---------------------------------------------------------------------
-- Conventions used in every migration:
--   * Tables live in `public` (exposed through the Data API with RLS ON).
--   * Security helpers live in `private` (NOT exposed through the API).
--   * Primary keys are TEXT and keep the original Firestore document ids,
--     so deep links, share links and certificate QR codes keep working.
--   * Columns are snake_case. The client data layer maps camelCase keys.
--   * Timestamps written by the app (createdAt/updatedAt/...At) are
--     timestamptz. Values that are signed (certificate/transcript issuedAt)
--     or typed by users (scheduledStart, dueDate) stay TEXT so they
--     round-trip byte-for-byte.
--   * Tables whose Firestore rules had no field whitelist (hasOnly) get an
--     `extra jsonb` column: a safety net that keeps any field the app
--     writes that is not yet a column (Firestore was schemaless). Tables
--     whose rules already fixed the allowed fields (CMS, enquiries, error
--     reports) have no `extra`, so the schema stays the whitelist.
--   * "PARITY GAP (S1-xx)" comments mark rules that deliberately copy the
--     current Firestore behaviour, including known weaknesses, so that the
--     migration changes nothing. They are fixed later by the roadmap tasks.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Ids
-- ---------------------------------------------------------------------
-- Firestore-style 20 character random id (used when the app omits one).
create or replace function private.gen_id()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(
    substr('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
           (get_byte(extensions.gen_random_bytes(1), 0) % 62) + 1, 1), '')
  from generate_series(1, 20);
$$;

-- Same rule as Firestore isValidId(): 1..128 chars of [A-Za-z0-9_-].
create or replace function private.is_valid_id(p_id text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_id is not null and p_id ~ '^[A-Za-z0-9_-]{1,128}$';
$$;

-- ---------------------------------------------------------------------
-- Execution context
-- ---------------------------------------------------------------------
-- True for trusted server-side callers: requests made with the service_role
-- key, or direct database sessions (migrations, SQL editor, data import)
-- that carry no API JWT at all. Guard triggers let these through so admin
-- scripts and the data migration can write freely.
-- NOTE: do not use current_user here: inside SECURITY DEFINER functions it
-- is the function owner, which would make every caller look trusted.
create or replace function private.is_trusted_backend()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.role(), '') = 'service_role'
      or (coalesce(auth.role(), '') = ''
          and session_user <> 'authenticator'
          and coalesce(current_setting('role', true), 'none') not in ('anon', 'authenticated'));
$$;

-- ---------------------------------------------------------------------
-- Generic guard: listed columns may never change after insert.
-- Usage: create trigger ... before update ... execute function
--          private.guard_immutable_columns('id', 'created_at');
-- ---------------------------------------------------------------------
create or replace function private.guard_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  col text;
  old_json jsonb := to_jsonb(old);
  new_json jsonb := to_jsonb(new);
begin
  if private.is_trusted_backend() then
    return new;
  end if;
  foreach col in array tg_argv loop
    if (old_json -> col) is distinct from (new_json -> col) then
      raise exception 'Field "%" on % cannot be changed.', col, tg_table_name
        using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

-- Helper to fail a guard with a Firestore-like permission error.
create or replace function private.deny(p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = '42501';
end;
$$;

-- Health check (replaces Firestore `test/connection`).
create or replace function public.health()
returns text
language sql
stable
set search_path = ''
as $$ select 'ok'::text; $$;

grant execute on function public.health() to anon, authenticated;
grant execute on all functions in schema private to anon, authenticated, service_role;
