-- =====================================================================
-- Sportech Fitness, piece F6: a programme is shown only after a checker approved it.
--
-- Checkers: the owner (super admin), and Fitness administrators the owner has chosen (fitness_checkers).
-- Steps: draft > waiting > approved, or returned with a note. Any change of a programme, or of the name,
-- video, steps, safety tips, level, body part or equipment of an exercise in it, takes the approval away.
-- A chosen checker cannot approve a programme that he or she changed last; the owner can.
-- The step is changed only by the two functions below; people cannot write it directly.

create table public.fitness_checkers (
  id text primary key references public.admins (id) on delete cascade,
  training text not null check (char_length(btrim(training)) between 3 and 160),
  added_at timestamptz not null default now()
);
alter table public.fitness_checkers enable row level security;
revoke all on public.fitness_checkers from public, anon, authenticated;
grant select, insert, update, delete on public.fitness_checkers to authenticated;
grant all on public.fitness_checkers to service_role;
create policy fitness_checkers_read on public.fitness_checkers for select to authenticated
  using ((select private.is_super_admin()) or id = (select private.app_uid()));
create policy fitness_checkers_add on public.fitness_checkers for insert to authenticated
  with check ((select private.is_super_admin()));
create policy fitness_checkers_change on public.fitness_checkers for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy fitness_checkers_remove on public.fitness_checkers for delete to authenticated
  using ((select private.is_super_admin()));

create or replace function private.is_fitness_checker()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
      or (private.is_fitness_admin() and exists (select 1 from public.fitness_checkers c where c.id = private.app_uid()));
$$;

alter table public.fitness_programmes
  add column status text not null default 'draft' check (status in ('draft', 'waiting', 'approved', 'returned')),
  add column check_note text check (char_length(check_note) <= 500),
  add column changed_by text,
  add column checked_by text,
  add column checked_by_name text,
  add column checked_at timestamptz;

-- Programmes made before this piece were never checked.
update public.fitness_programmes set is_shown = false where is_shown;
alter table public.fitness_programmes add constraint fitness_programmes_shown_is_approved check (not is_shown or status = 'approved');

-- People write the content and "shown"; the other columns are kept by the triggers and functions.
revoke insert, update on public.fitness_programmes from authenticated;
grant insert (id, name, summary, picture, level, goal, audience, plan, is_shown),
      update (name, summary, picture, level, goal, audience, plan, is_shown) on public.fitness_programmes to authenticated;

create or replace function private.fitness_programme_complete(p_summary text, p_plan jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select btrim(p_summary) <> ''
     and exists (select 1 from private.fitness_plan_exercises(p_plan))
     and not exists (select 1 from jsonb_array_elements(p_plan) w where jsonb_array_length(w.value -> 'days') = 0)
     and not exists (select 1 from jsonb_array_elements(p_plan) w, jsonb_array_elements(w.value -> 'days') d
                      where not (d.value -> 'rest')::boolean and jsonb_array_length(d.value -> 'items') = 0)
     and not exists (select 1 from private.fitness_plan_exercises(p_plan) x
                      where not exists (select 1 from public.fitness_exercises e where e.id = x and e.is_shown));
$$;

create or replace function private.check_fitness_programme()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (new.name, new.summary, new.picture, new.level, new.goal, new.audience, new.plan)
       is distinct from (old.name, old.summary, old.picture, old.level, old.goal, old.audience, old.plan) then
    new.status := 'draft';
    new.is_shown := false;
    new.changed_by := private.app_uid();
    new.checked_by := null;
    new.checked_by_name := null;
    new.checked_at := null;
  end if;
  if new.is_shown and not old.is_shown and not private.fitness_programme_complete(new.summary, new.plan) then
    raise exception 'This programme is not complete yet.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- A changed exercise has to be looked at again in every approved programme that uses it.
create or replace function private.recheck_fitness_programmes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.fitness_programmes p
     set status = case when p.status = 'approved' then 'waiting' else p.status end, is_shown = false,
         changed_by = private.app_uid(), checked_by = null, checked_by_name = null, checked_at = null,
         check_note = left('The exercise “' || new.name || '” was changed.', 500)
   where p.status in ('approved', 'waiting')
     and p.id in (select l.programme_id from public.fitness_programme_exercises l where l.exercise_id = new.id);
  return null;
end;
$$;
create trigger fitness_exercises_recheck after update on public.fitness_exercises
  for each row when ((old.name, old.youtube_id, old.steps, old.safety_tips, old.level, old.body_part, old.equipment, old.equipment_note)
    is distinct from (new.name, new.youtube_id, new.steps, new.safety_tips, new.level, new.body_part, new.equipment, new.equipment_note))
  execute function private.recheck_fitness_programmes();

create or replace function public.fitness_send_for_check(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare p public.fitness_programmes;
begin
  if not private.is_fitness_admin() then perform private.deny('Only a Fitness administrator can do this.'); end if;
  select * into p from public.fitness_programmes where id = p_id for update;
  if p.id is null then raise exception 'This programme was not found.' using errcode = 'P0002'; end if;
  if p.status not in ('draft', 'returned') then raise exception 'This programme was already sent or approved.' using errcode = '55000'; end if;
  if not private.fitness_programme_complete(p.summary, p.plan) then raise exception 'This programme is not complete yet.' using errcode = '23514'; end if;
  update public.fitness_programmes set status = 'waiting', check_note = null where id = p_id;
end;
$$;

-- p_seen: the "updated_at" of what the checker looked at, so nobody approves something that changed meanwhile.
create or replace function public.fitness_check_programme(p_id uuid, p_approve boolean, p_note text, p_seen timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare p public.fitness_programmes;
begin
  if not private.is_fitness_checker() then perform private.deny('Only a checker can do this.'); end if;
  select * into p from public.fitness_programmes where id = p_id for update;
  if p.id is null then raise exception 'This programme was not found.' using errcode = 'P0002'; end if;
  if p.status <> 'waiting' or p.updated_at is distinct from p_seen then
    raise exception 'This programme changed while you were looking.' using errcode = '55000';
  end if;
  if p_approve is null or (not p_approve and char_length(btrim(coalesce(p_note, ''))) < 3) or char_length(p_note) > 500 then
    raise exception 'A note is needed.' using errcode = '22023';
  end if;
  if p_approve then
    if not private.is_super_admin() and p.changed_by = private.app_uid() then
      perform private.deny('You changed this programme yourself, so someone else must approve it.');
    end if;
    if not private.fitness_programme_complete(p.summary, p.plan) then raise exception 'This programme is not complete yet.' using errcode = '23514'; end if;
  end if;
  update public.fitness_programmes
     set status = case when p_approve then 'approved' else 'returned' end,
         check_note = nullif(btrim(coalesce(p_note, '')), ''),
         checked_by = private.app_uid(), checked_at = now(),
         checked_by_name = coalesce((select nullif(btrim(a.display_name), '') from public.admins a where a.id = private.app_uid()), 'Sportech')
   where id = p_id;
end;
$$;

create or replace function public.am_i_fitness_checker()
returns boolean language sql stable set search_path = ''
as $$ select private.is_fitness_checker(); $$;

revoke all on function private.recheck_fitness_programmes(), public.fitness_send_for_check(uuid),
  public.fitness_check_programme(uuid, boolean, text, timestamptz), public.am_i_fitness_checker() from public, anon, authenticated;
grant execute on function public.fitness_send_for_check(uuid), public.fitness_check_programme(uuid, boolean, text, timestamptz),
  public.am_i_fitness_checker() to authenticated;
grant execute on function private.is_fitness_checker(), private.fitness_programme_complete(text, jsonb) to authenticated, service_role;
