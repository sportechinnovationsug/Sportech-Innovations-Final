-- =====================================================================
-- Sportech Fitness, piece F17a-2: who has a paid programme keeps it.
--
-- * Each approval saves the whole programme with its exercises. While the programme is changed, checked
--   again or taken off the list, the people who have it train with that version. The next approval
--   replaces it.
-- * When something is unsafe, a checker closes the programme for everyone. The next approval opens it again.
-- The people who have it get a message in both cases.

create table public.fitness_programme_versions (
  programme_id uuid primary key references public.fitness_programmes (id) on delete cascade,
  data jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.fitness_programme_versions enable row level security;
-- Nobody reads or writes this directly; the functions below give a person only what he or she has.
revoke all on public.fitness_programme_versions from public, anon, authenticated;
grant all on public.fitness_programme_versions to service_role;

alter table public.fitness_programmes
  -- When the version that people keep was approved, and since when it is closed for everyone.
  add column kept_at timestamptz,
  add column closed_at timestamptz;

create or replace function private.fitness_version(p public.fitness_programmes)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'summary', p.summary, 'picture', p.picture, 'level', p.level, 'goal', p.goal, 'audience', p.audience,
    'language', p.language, 'checked_by', p.checked_by_name, 'checked_at', p.checked_at, 'plan', p.plan,
    'equipment', (select case when bool_or(e.equipment = 'field') then 'field' when bool_or(e.equipment = 'simple') then 'simple' else 'none' end
                    from public.fitness_exercises e where e.id in (select private.fitness_plan_exercises(p.plan))),
    'first_youtube_id', (select e.youtube_id
                    from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n),
                         jsonb_array_elements(d.v -> 'items') with ordinality i(v, n), public.fitness_exercises e
                   where e.id = (i.v ->> 'exercise')::uuid order by w.n, d.n, i.n limit 1),
    'exercises', (select jsonb_object_agg(e.id, jsonb_build_object('name', e.name, 'equipment', e.equipment, 'equipment_note', e.equipment_note,
                         'language', e.language, 'youtube_id', e.youtube_id, 'picture', e.picture, 'steps', e.steps, 'safety_tips', e.safety_tips))
                    from public.fitness_exercises e where e.id in (select private.fitness_plan_exercises(p.plan))));
$$;

create or replace function private.keep_fitness_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.fitness_programme_versions (programme_id, data) values (new.id, private.fitness_version(new))
    on conflict (programme_id) do update set data = excluded.data, saved_at = now();
  new.kept_at := now();
  new.closed_at := null;
  return new;
end;
$$;
-- The name sorts after fitness_programmes_check, which takes the approval away when the content changes.
create trigger fitness_programmes_keep_version before update on public.fitness_programmes
  for each row when (new.status = 'approved' and old.status <> 'approved') execute function private.keep_fitness_version();

-- The version a signed-in person keeps, or nothing: not his or hers, never approved, or closed for safety.
create or replace function private.kept_programme(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select k.data
    from public.fitness_programme_versions k
    join public.fitness_programmes p on p.id = k.programme_id
   where k.programme_id = p_id and p.closed_at is null and auth.uid() is not null and private.has_fitness_access(auth.uid(), p_id);
$$;
revoke all on function private.fitness_version(public.fitness_programmes), private.keep_fitness_version(), private.kept_programme(uuid) from public, anon, authenticated;

insert into public.fitness_programme_versions (programme_id, data) select p.id, private.fitness_version(p) from public.fitness_programmes p where p.status = 'approved';
update public.fitness_programmes set kept_at = coalesce(checked_at, now()) where status = 'approved';

-- ---------------------------------------------------------------------
-- Closing for safety
-- ---------------------------------------------------------------------
create or replace function private.tell_fitness_people(p_id uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  -- The person who trains, and the person who paid.
  select private.notify(x.person, 'fitness', p_kind, p_title, p_body, p_link, p_id::text)
    from (select pr.app_uid as person from public.fitness_access a join public.profiles pr on pr.id = a.user_id where a.programme_id = p_id
          union
          select y.user_id from public.fitness_access a join public.payments y on y.id = a.payment_id where a.programme_id = p_id) x;
$$;
revoke all on function private.tell_fitness_people(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.fitness_close_programme(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare p public.fitness_programmes;
begin
  if not private.is_fitness_checker() then perform private.deny('Only a checker can do this.'); end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 or char_length(p_note) > 500 then raise exception 'A note is needed.' using errcode = '22023'; end if;
  select * into p from public.fitness_programmes where id = p_id for update;
  if p.id is null then raise exception 'This programme was not found.' using errcode = 'P0002'; end if;
  if p.kept_at is null or p.closed_at is not null then raise exception 'This programme is not open for anyone.' using errcode = '55000'; end if;
  update public.fitness_programmes
     set closed_at = now(), is_shown = false, check_note = btrim(p_note),
         status = case when status in ('approved', 'waiting') then 'returned' else status end
   where id = p_id;
  begin
    perform private.tell_fitness_people(p_id, 'fitness_closed', 'Closed for now: ' || (select k.data ->> 'name' from public.fitness_programme_versions k where k.programme_id = p_id),
      'Something in this programme must be checked first. Please do not train with it now. We tell you when it is open again.', null);
  exception when others then raise warning 'fitness closing messages: %', sqlerrm; -- Closing goes first.
  end;
end;
$$;
revoke all on function public.fitness_close_programme(uuid, text) from public, anon, authenticated;
grant execute on function public.fitness_close_programme(uuid, text) to authenticated;

create or replace function private.tell_fitness_open_again()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell_fitness_people(new.id, 'fitness_open', 'Open again: ' || new.name, 'This programme was checked again. You can go on training.', 'fitness-programme:' || new.id);
  return null;
exception when others then
  raise warning 'fitness opening messages: %', sqlerrm;
  return null;
end;
$$;
revoke all on function private.tell_fitness_open_again() from public, anon, authenticated;
create trigger fitness_programmes_open_again after update on public.fitness_programmes
  for each row when (old.closed_at is not null and new.closed_at is null) execute function private.tell_fitness_open_again();

-- ---------------------------------------------------------------------
-- List, page, training and refund facts with the kept version
-- ---------------------------------------------------------------------
create or replace function public.fitness_programme_list()
returns table (id uuid, name text, summary text, picture text, youtube_id text, level text, goal text, audience text,
               equipment text, weeks integer, training_days integer, language text, price_ugx integer, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
  select p.id, p.name, p.summary, p.picture,
         -- Without an own picture, the card shows the one of the first exercise.
         case when p.picture is null then (
           select e.youtube_id
             from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n),
                  jsonb_array_elements(d.v -> 'items') with ordinality i(v, n), public.fitness_exercises e
            where e.id = (i.v ->> 'exercise')::uuid
            order by w.n, d.n, i.n limit 1) end,
         p.level, p.goal, p.audience,
         -- What the whole programme needs: a field, else simple equipment, else nothing.
         (select case when bool_or(e.equipment = 'field') then 'field' when bool_or(e.equipment = 'simple') then 'simple' else 'none' end
            from public.fitness_programme_exercises l join public.fitness_exercises e on e.id = l.exercise_id
           where l.programme_id = p.id),
         jsonb_array_length(p.plan),
         (select count(*)::integer from jsonb_array_elements(p.plan) w, jsonb_array_elements(w.value -> 'days') d where not (d.value -> 'rest')::boolean),
         p.language, p.price_ugx, private.has_fitness_access(auth.uid(), p.id)
    from public.fitness_programmes p
   where p.is_shown and p.status = 'approved' and (select private.can_see_fitness())
  union all
  -- What a person has and is not in the list now: the last approved version.
  select a.programme_id, k.v ->> 'name', k.v ->> 'summary', k.v ->> 'picture',
         case when k.v ->> 'picture' is null then k.v ->> 'first_youtube_id' end,
         k.v ->> 'level', k.v ->> 'goal', k.v ->> 'audience', k.v ->> 'equipment', jsonb_array_length(k.v -> 'plan'),
         (select count(*)::integer from jsonb_array_elements(k.v -> 'plan') w, jsonb_array_elements(w.value -> 'days') d where not (d.value -> 'rest')::boolean),
         k.v ->> 'language', p.price_ugx, true
    from public.fitness_access a
    join public.fitness_programmes p on p.id = a.programme_id and not (p.is_shown and p.status = 'approved')
    cross join lateral (select private.kept_programme(a.programme_id)) k(v)
   where a.user_id = auth.uid() and k.v is not null and (select private.can_see_fitness())
  ) every(id, name, summary, picture, youtube_id, level, goal, audience, equipment, weeks, training_days, language, price_ugx, mine)
   order by 2
   limit 300;
$$;

create or replace function public.fitness_programme_page(p_id uuid, p_visitor boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p public.fitness_programmes;
  v_mine boolean;
  v_full boolean;
  v_day jsonb;
  v_kept jsonb;
begin
  if not private.can_see_fitness() then return null; end if;
  select * into p from public.fitness_programmes where id = p_id and is_shown and status = 'approved';
  if p.id is null then
    -- Not in the list now. Who has it keeps the last approved version.
    v_kept := case when not coalesce(p_visitor, false) then private.kept_programme(p_id) end;
    if v_kept is null then return null; end if;
    select d.v into v_day
      from jsonb_array_elements(v_kept -> 'plan') with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
     where not (d.v -> 'rest')::boolean order by w.n, d.n limit 1;
    return (v_kept - 'equipment' - 'first_youtube_id') || jsonb_build_object('full', true, 'mine', true, 'kept', true, 'open_day', v_day ->> 'id',
      'price_ugx', (select x.price_ugx from public.fitness_programmes x where x.id = p_id));
  end if;
  v_mine := auth.uid() is not null and not coalesce(p_visitor, false) and private.has_fitness_access(auth.uid(), p.id);
  v_full := auth.uid() is not null and not coalesce(p_visitor, false) and (p.price_ugx = 0 or v_mine);
  select d.v into v_day
    from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
   where not (d.v -> 'rest')::boolean order by w.n, d.n limit 1;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'summary', p.summary, 'picture', p.picture, 'level', p.level, 'goal', p.goal, 'audience', p.audience, 'language', p.language,
    'checked_by', p.checked_by_name, 'checked_at', p.checked_at, 'plan', p.plan, 'full', v_full, 'price_ugx', p.price_ugx, 'mine', v_mine, 'open_day', v_day ->> 'id',
    'exercises', (
      select jsonb_object_agg(e.id, jsonb_build_object('name', e.name, 'equipment', e.equipment, 'equipment_note', e.equipment_note, 'language', e.language)
               || case when v_full or exists (select 1 from jsonb_array_elements(v_day -> 'items') i where i.value ->> 'exercise' = e.id::text)
                       then jsonb_build_object('youtube_id', e.youtube_id, 'picture', e.picture, 'steps', e.steps, 'safety_tips', e.safety_tips)
                       else '{}'::jsonb end)
        from public.fitness_programme_exercises l join public.fitness_exercises e on e.id = l.exercise_id
       where l.programme_id = p.id));
end;
$$;

create or replace function public.fitness_finish_training(p_id uuid, p_programme uuid, p_day text, p_sets integer, p_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.fitness_programmes;
  v_plan jsonb; v_kept jsonb;
  v_week integer; v_day_no integer; v_day jsonb; v_total integer;
begin
  if auth.uid() is null or not private.can_see_fitness() then perform private.deny('Please sign in first.'); end if;
  if private.fitness_health_date(auth.uid()) is null then perform private.deny('Please answer the health questions first.'); end if;
  if p_id is null then raise exception 'Something is missing.' using errcode = '22023'; end if;
  if exists (select 1 from public.fitness_trainings t where t.id = p_id and t.user_id = auth.uid()) then return; end if;
  -- Also when the programme was hidden during the training: the person did train.
  select * into p from public.fitness_programmes where id = p_programme;
  -- While it is being changed, people train with the last approved version.
  select k.data into v_kept from public.fitness_programme_versions k where k.programme_id = p.id;
  v_plan := case when v_kept is null or (p.is_shown and p.status = 'approved') then p.plan else v_kept -> 'plan' end;
  select w.n, d.n, d.v into v_week, v_day_no, v_day
    from jsonb_array_elements(v_plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
   where d.v ->> 'id' = p_day and not (d.v -> 'rest')::boolean;
  if v_day is null then raise exception 'This training day is no longer in the programme.' using errcode = 'P0002'; end if;
  -- Of a paid programme, only the first training day is free to try.
  if p.price_ugx > 0 and not private.has_fitness_access(auth.uid(), p.id) and p_day is distinct from (
       select f.v ->> 'id' from jsonb_array_elements(v_plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality f(v, n)
        where not (f.v -> 'rest')::boolean order by w.n, f.n limit 1) then
    perform private.deny('This training day opens when the programme is paid.');
  end if;
  select sum((i.value ->> 'sets')::integer) into v_total from jsonb_array_elements(v_day -> 'items') i;
  if p_sets is null or p_sets not between 1 and v_total or p_seconds is null or p_seconds not between 0 and 21600 then
    raise exception 'These numbers are not possible.' using errcode = '22023';
  end if;
  if (select count(*) from public.fitness_trainings t where t.user_id = auth.uid() and t.finished_at > now() - interval '1 day') >= 20 then
    perform private.deny('That is enough training for one day. Please rest.');
  end if;
  insert into public.fitness_trainings (id, user_id, programme_id, programme_name, day_id, week_no, day_no, sets_done, sets_total, seconds)
    values (p_id, auth.uid(), p.id, case when v_plan = p.plan then p.name else coalesce(v_kept ->> 'name', p.name) end, p_day, v_week, v_day_no, p_sets, v_total, p_seconds);
end;
$$;

create or replace function public.fitness_access_use()
returns table (access_id uuid, payment_id text, opened_at timestamptz, training_days integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.payment_id, a.created_at,
         (select count(distinct t.day_id)::integer
            from public.fitness_trainings t
           where t.user_id = a.user_id and t.programme_id = a.programme_id and t.finished_at >= a.created_at
             and t.day_id is distinct from (
               select d.v ->> 'id'
                 from jsonb_array_elements(coalesce(k.data -> 'plan', p.plan)) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
                where not (d.v -> 'rest')::boolean order by w.n, d.n limit 1))
    from public.fitness_access a
    join public.fitness_programmes p on p.id = a.programme_id
    left join public.fitness_programme_versions k on k.programme_id = p.id
   where (select private.is_fitness_admin()) and a.source <> 'before'
   order by a.created_at desc
   limit 2000;
$$;
