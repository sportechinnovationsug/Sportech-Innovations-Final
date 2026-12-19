-- Task 5.2a: Podcast team accounts and roles (security gap S4-01, part 1).
--
-- Until now every Education educator could create, edit and publish Podcast
-- episodes, highlights and posters. Podcast work is now limited to members of
-- the Podcast team: staff accounts that a Podcast admin adds with a role
-- (host or producer), the podcast categories they handle and a status.
-- Paused members and educators who are not on the team lose Podcast access.
-- Category limits and the review step for publishing follow in task 5.2c.

create table if not exists public.podcast_team (
  id text primary key references public.educators (id) on delete cascade,
  role text not null check (role in ('host', 'producer')),
  categories text[] not null check (
    cardinality(categories) between 1 and 3
    and categories <@ array['tech', 'sports', 'sports_tech']::text[]
  ),
  status text not null default 'active' check (status in ('active', 'paused')),
  added_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.podcast_team enable row level security;
grant select, insert, update, delete on public.podcast_team to authenticated;
grant all on public.podcast_team to service_role;

create policy podcast_team_select on public.podcast_team for select
  using ((select private.is_podcast_admin()) or id = (select private.app_uid()));
create policy podcast_team_insert on public.podcast_team for insert
  with check ((select private.is_podcast_admin()));
create policy podcast_team_update on public.podcast_team for update
  using ((select private.is_podcast_admin()))
  with check ((select private.is_podcast_admin()));
create policy podcast_team_delete on public.podcast_team for delete
  using ((select private.is_podcast_admin()));

create or replace function private.podcast_team_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.added_by := private.app_uid();
  else
    new.created_at := old.created_at;
    new.added_by := old.added_by;
  end if;
  return new;
end;
$$;

create trigger podcast_team_stamp
  before insert or update on public.podcast_team
  for each row execute function private.podcast_team_stamp();

-- An active Podcast team member with a working staff account.
create or replace function private.is_podcast_team_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_educator() and exists (
    select 1 from public.podcast_team t
    where t.id = private.app_uid() and t.status = 'active'
  );
$$;

-- Staff accounts a Podcast admin can add to the team (they cannot read the
-- educators table itself, which belongs to Education admins).
create or replace function public.list_staff_accounts_for_podcast()
returns table (id text, display_name text, email text, title text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_podcast_admin() then
    perform private.deny('Only Podcast admins can see the staff list.');
  end if;
  return query
    select e.id, e.display_name, e.email, e.title
    from public.educators e
    where e.status is null or e.status not in ('suspended', 'deleted')
    order by lower(coalesce(e.display_name, e.email, e.id));
end;
$$;

revoke all on function public.list_staff_accounts_for_podcast() from public, anon;
grant execute on function public.list_staff_accounts_for_podcast() to authenticated;

-- Episodes, highlights and posters: Podcast admins, or team members for their own items.
drop policy if exists sportech_talks_insert on public.sportech_talks;
create policy sportech_talks_insert on public.sportech_talks for insert
  with check (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member()) and created_by = (select private.app_uid()))
  );
drop policy if exists sportech_talks_update on public.sportech_talks;
create policy sportech_talks_update on public.sportech_talks for update
  using (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member()) and created_by = (select private.app_uid()))
  )
  with check (true);
drop policy if exists sportech_talks_delete on public.sportech_talks;
create policy sportech_talks_delete on public.sportech_talks for delete
  using (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member()) and created_by = (select private.app_uid()))
  );

drop policy if exists sportech_talk_showcase_insert on public.sportech_talk_showcase;
create policy sportech_talk_showcase_insert on public.sportech_talk_showcase for insert
  with check (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member()) and created_by = (select private.app_uid()))
  );
drop policy if exists sportech_talk_showcase_update on public.sportech_talk_showcase;
create policy sportech_talk_showcase_update on public.sportech_talk_showcase for update
  using (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member()) and created_by = (select private.app_uid()))
  )
  with check (true);
drop policy if exists sportech_talk_showcase_delete on public.sportech_talk_showcase;
create policy sportech_talk_showcase_delete on public.sportech_talk_showcase for delete
  using (
    (select private.is_podcast_admin())
    or ((select private.is_podcast_team_member()) and created_by = (select private.app_uid()))
  );

-- Owner of an episode for chat moderation and highlights: an active team member.
create or replace function private.is_talk_owner(p_talk_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_podcast_team_member() and exists (
    select 1 from public.sportech_talks t
    where t.id = p_talk_id and t.created_by = private.app_uid()
  );
$$;
