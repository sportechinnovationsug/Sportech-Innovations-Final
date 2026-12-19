-- Task 5.2b: Podcast topic proposals and admin approval.
--
-- Podcast team members propose episode topics in their own categories. A
-- Podcast admin approves or rejects each proposal with a note. Team members
-- see and change only their own proposals, and only while they are waiting;
-- only Podcast admins decide.

create or replace function private.podcast_team_has_category(p_category text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_category is not null and private.is_podcast_team_member() and exists (
    select 1 from public.podcast_team t
    where t.id = private.app_uid() and p_category = any (t.categories)
  );
$$;

create table if not exists public.podcast_topic_proposals (
  id text primary key default gen_random_uuid()::text,
  proposed_by text not null references public.educators (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  category text not null check (category in ('tech', 'sports', 'sports_tech')),
  summary text not null check (char_length(btrim(summary)) between 10 and 2000),
  planned_guests text check (planned_guests is null or char_length(planned_guests) <= 500),
  planned_date date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists podcast_topic_proposals_proposed_by_idx
  on public.podcast_topic_proposals (proposed_by);
create index if not exists podcast_topic_proposals_status_idx
  on public.podcast_topic_proposals (status, created_at desc);

alter table public.podcast_topic_proposals enable row level security;
grant select, insert, update, delete on public.podcast_topic_proposals to authenticated;
grant all on public.podcast_topic_proposals to service_role;

create policy podcast_topic_proposals_select on public.podcast_topic_proposals for select
  using ((select private.is_podcast_admin()) or proposed_by = (select private.app_uid()));

create policy podcast_topic_proposals_insert on public.podcast_topic_proposals for insert
  with check (
    proposed_by = (select private.app_uid())
    and private.podcast_team_has_category(category)
    and status = 'pending'
    and admin_note is null
  );

create policy podcast_topic_proposals_update on public.podcast_topic_proposals for update
  using (
    (select private.is_podcast_admin())
    or (proposed_by = (select private.app_uid()) and status = 'pending' and (select private.is_podcast_team_member()))
  )
  with check (
    (select private.is_podcast_admin())
    or (proposed_by = (select private.app_uid()) and status = 'pending' and private.podcast_team_has_category(category))
  );

create policy podcast_topic_proposals_delete on public.podcast_topic_proposals for delete
  using (
    (select private.is_podcast_admin())
    or (proposed_by = (select private.app_uid()) and status = 'pending')
  );

-- Who may change which fields, and the database's own stamps.
create or replace function private.guard_podcast_topic_proposal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_admin boolean := private.is_podcast_admin();
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.status := 'pending';
    new.admin_note := null;
    new.decided_by := null;
    new.decided_at := null;
    return new;
  end if;

  new.id := old.id;
  new.proposed_by := old.proposed_by;
  new.created_at := old.created_at;

  if is_admin and old.proposed_by is distinct from private.app_uid() then
    -- A Podcast admin decides; the proposal's own wording stays as written.
    if (new.title, new.category, new.summary, new.planned_guests, new.planned_date)
       is distinct from
       (old.title, old.category, old.summary, old.planned_guests, old.planned_date) then
      perform private.deny('Podcast admins approve or reject proposals; the wording belongs to the team member.');
    end if;
    if new.status = 'pending' then
      new.decided_by := null;
      new.decided_at := null;
    elsif new.status is distinct from old.status or new.admin_note is distinct from old.admin_note then
      new.decided_by := private.app_uid();
      new.decided_at := now();
    else
      new.decided_by := old.decided_by;
      new.decided_at := old.decided_at;
    end if;
    return new;
  end if;

  -- The team member edits their own proposal while it waits for a decision.
  if old.status <> 'pending' or new.status <> 'pending' or new.admin_note is distinct from old.admin_note then
    perform private.deny('Only a Podcast admin can approve or reject a topic proposal.');
  end if;
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;

create trigger podcast_topic_proposals_guard
  before insert or update on public.podcast_topic_proposals
  for each row execute function private.guard_podcast_topic_proposal();
