-- =====================================================================
-- Sportech Fitness, piece F9: the health questions before the first training.
--
-- Health answers are very private, so they never leave the person's phone. Only this is kept: when the
-- person finished the questions, and which set of questions it was. Whether a "yes" was among them, or a
-- doctor was asked, is not kept either. Asked again after a year or when the questions change.
-- The row goes away with the account (also in private.delete_child, which deletes the auth user).

-- Raise this together with HEALTH_VERSION in src/services/fitness/fitnessHealthService.ts.
create or replace function private.fitness_health_version()
returns integer language sql immutable set search_path = '' as $$ select 1; $$;

create table public.fitness_health_checks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version integer not null,
  finished_at timestamptz not null default now()
);
alter table public.fitness_health_checks enable row level security;
-- Nobody reads or writes the table directly, not even administrators; people use the two functions below.
revoke all on public.fitness_health_checks from public, anon, authenticated;
grant all on public.fitness_health_checks to service_role;
create trigger a_require_confirmed_age before insert on public.fitness_health_checks
  for each row execute function private.require_confirmed_age();

-- The training screen (piece F10) asks this before it lets someone start.
create or replace function private.fitness_health_date(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select h.finished_at from public.fitness_health_checks h
   where h.user_id = p_user and h.version = private.fitness_health_version() and h.finished_at > now() - interval '1 year';
$$;

-- The own date, or nothing when the questions must be answered (again).
create or replace function public.my_fitness_health_date()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$ select private.fitness_health_date(auth.uid()) where private.can_see_fitness(); $$;

create or replace function public.finish_fitness_health(p_version integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.can_see_fitness() then perform private.deny('Please sign in first.'); end if;
  -- For under 18 the parent will answer (piece F14).
  if (private.child_consent(auth.uid())).id is not null then perform private.deny('Your parent or guardian must answer the health questions.'); end if;
  if p_version is distinct from private.fitness_health_version() then
    raise exception 'The questions changed. Please reload the page.' using errcode = '55000';
  end if;
  insert into public.fitness_health_checks (user_id, version) values (auth.uid(), p_version)
    on conflict (user_id) do update set version = excluded.version, finished_at = now();
  return private.fitness_health_date(auth.uid());
end;
$$;

revoke all on function private.fitness_health_date(uuid), public.my_fitness_health_date(), public.finish_fitness_health(integer)
  from public, anon, authenticated;
grant execute on function public.my_fitness_health_date(), public.finish_fitness_health(integer) to authenticated;
