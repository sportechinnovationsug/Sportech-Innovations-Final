-- =====================================================================
-- Sportech Fitness, piece F10: finished trainings.
--
-- One row for each finished training. Written only by fitness_finish_training, which needs the health
-- questions (piece F9) and works out the week, day and number of sets itself. The id is made on the
-- phone when the training starts, so sending it twice after a bad connection counts once.
-- The rows go away with the account (also in private.delete_child, which deletes the auth user).

create table public.fitness_trainings (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  programme_id uuid references public.fitness_programmes (id) on delete set null,
  programme_name text not null,
  day_id text not null,
  week_no integer not null,
  day_no integer not null,
  sets_done integer not null check (sets_done between 1 and 200),
  sets_total integer not null,
  seconds integer not null check (seconds between 0 and 21600),
  finished_at timestamptz not null default now()
);
create index fitness_trainings_user_idx on public.fitness_trainings (user_id, finished_at desc);
create index fitness_trainings_programme_idx on public.fitness_trainings (programme_id);
alter table public.fitness_trainings enable row level security;
revoke all on public.fitness_trainings from public, anon, authenticated;
grant select on public.fitness_trainings to authenticated;
grant all on public.fitness_trainings to service_role;
create policy fitness_trainings_own on public.fitness_trainings for select to authenticated
  using (user_id = (select auth.uid()));
create trigger a_require_confirmed_age before insert on public.fitness_trainings
  for each row execute function private.require_confirmed_age();

create or replace function public.fitness_finish_training(p_id uuid, p_programme uuid, p_day text, p_sets integer, p_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.fitness_programmes;
  v_week integer; v_day_no integer; v_day jsonb; v_total integer;
begin
  if auth.uid() is null or not private.can_see_fitness() then perform private.deny('Please sign in first.'); end if;
  if private.fitness_health_date(auth.uid()) is null then perform private.deny('Please answer the health questions first.'); end if;
  if p_id is null then raise exception 'Something is missing.' using errcode = '22023'; end if;
  if exists (select 1 from public.fitness_trainings t where t.id = p_id and t.user_id = auth.uid()) then return; end if;
  -- Also when the programme was hidden during the training: the person did train.
  select * into p from public.fitness_programmes where id = p_programme;
  select w.n, d.n, d.v into v_week, v_day_no, v_day
    from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality d(v, n)
   where d.v ->> 'id' = p_day and not (d.v -> 'rest')::boolean;
  if v_day is null then raise exception 'This training day is no longer in the programme.' using errcode = 'P0002'; end if;
  select sum((i.value ->> 'sets')::integer) into v_total from jsonb_array_elements(v_day -> 'items') i;
  if p_sets is null or p_sets not between 1 and v_total or p_seconds is null or p_seconds not between 0 and 21600 then
    raise exception 'These numbers are not possible.' using errcode = '22023';
  end if;
  if (select count(*) from public.fitness_trainings t where t.user_id = auth.uid() and t.finished_at > now() - interval '1 day') >= 20 then
    perform private.deny('That is enough training for one day. Please rest.');
  end if;
  insert into public.fitness_trainings (id, user_id, programme_id, programme_name, day_id, week_no, day_no, sets_done, sets_total, seconds)
    values (p_id, auth.uid(), p.id, p.name, p_day, v_week, v_day_no, p_sets, v_total, p_seconds);
end;
$$;
revoke all on function public.fitness_finish_training(uuid, uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.fitness_finish_training(uuid, uuid, text, integer, integer) to authenticated;
