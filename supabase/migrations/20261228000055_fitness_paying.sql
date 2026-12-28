-- =====================================================================
-- Sportech Fitness, piece F15: paid programmes. A person pays once and keeps the programme.
--
-- The price is on the programme (0 = free). fitness_access holds who may open a paid programme: after a
-- confirmed Pesapal payment, or because an administrator marked it as paid. The first training day of a
-- paid programme is free to try. A parent pays for a child (children cannot pay, see require_payer_age).
-- A price does not touch the safety check, so a changed price needs no new approval.
-- A programme that somebody bought cannot be deleted, only hidden.

alter table public.fitness_programmes
  add column price_ugx integer not null default 0 check (price_ugx = 0 or price_ugx between 1000 and 5000000);
grant insert (price_ugx), update (price_ugx) on public.fitness_programmes to authenticated;

create table public.fitness_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  programme_id uuid not null references public.fitness_programmes (id) on delete restrict,
  -- payment: online. admin: marked as paid. before: trained with it when it was still free.
  source text not null check (source in ('payment', 'admin', 'before')),
  payment_id text unique references public.payments (id) on delete restrict,
  given_by text,
  created_at timestamptz not null default now(),
  constraint fitness_access_payment_has_id check ((source = 'payment') = (payment_id is not null)),
  unique (user_id, programme_id)
);
create index fitness_access_programme_idx on public.fitness_access (programme_id);
alter table public.fitness_access enable row level security;
-- Nobody reads or writes the table directly; everything goes through the functions below.
revoke all on public.fitness_access from public, anon, authenticated;
grant all on public.fitness_access to service_role;
create trigger a_require_confirmed_age before insert on public.fitness_access
  for each row execute function private.require_confirmed_age();

create or replace function private.has_fitness_access(p_user uuid, p_programme uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.fitness_access a where a.user_id = p_user and a.programme_id = p_programme); $$;
revoke all on function private.has_fitness_access(uuid, uuid) from public, anon, authenticated;

-- The same rule as my_child_account (piece F14), for the payment server, which knows the parent by id.
create or replace function private.child_account_of(p_parent uuid, p_id text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
    from public.parent_requests r
    join auth.users u on u.id = r.child_user_id or (r.child_user_id is null and lower(u.email) = r.child_email)
   where r.id = p_id and r.parent_user_id = p_parent and private.adult_email(p_parent) is not null
     and (private.child_consent(u.id)).id = r.id
   limit 1;
$$;
revoke all on function private.child_account_of(uuid, text) from public, anon, authenticated;
create or replace function private.my_child_account(p_id text)
returns uuid language sql stable security definer set search_path = ''
as $$ select private.child_account_of(auth.uid(), p_id); $$;

-- Who trained with a free programme keeps it when it gets a price.
create or replace function private.keep_fitness_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.fitness_access (user_id, programme_id, source)
    select distinct t.user_id, new.id, 'before' from public.fitness_trainings t where t.programme_id = new.id
    on conflict (user_id, programme_id) do nothing;
  return null;
end;
$$;
revoke all on function private.keep_fitness_access() from public, anon, authenticated;
create trigger fitness_programmes_keep_access after update of price_ugx on public.fitness_programmes
  for each row when (old.price_ugx = 0 and new.price_ugx > 0) execute function private.keep_fitness_access();

-- ---------------------------------------------------------------------
-- Lists, page and training
-- ---------------------------------------------------------------------
drop function public.fitness_programme_list();
create function public.fitness_programme_list()
returns table (id uuid, name text, summary text, picture text, youtube_id text, level text, goal text, audience text,
               equipment text, weeks integer, training_days integer, language text, price_ugx integer, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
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
   order by p.name
   limit 300;
$$;
revoke all on function public.fitness_programme_list() from public, anon, authenticated;
grant execute on function public.fitness_programme_list() to anon, authenticated;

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
begin
  if not private.can_see_fitness() then return null; end if;
  select * into p from public.fitness_programmes where id = p_id and is_shown and status = 'approved';
  if p.id is null then return null; end if;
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
  -- Of a paid programme, only the first training day is free to try.
  if p.price_ugx > 0 and not private.has_fitness_access(auth.uid(), p.id) and p_day is distinct from (
       select f.v ->> 'id' from jsonb_array_elements(p.plan) with ordinality w(v, n), jsonb_array_elements(w.v -> 'days') with ordinality f(v, n)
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
    values (p_id, auth.uid(), p.id, p.name, p_day, v_week, v_day_no, p_sets, v_total, p_seconds);
end;
$$;

-- ---------------------------------------------------------------------
-- Online payment
-- ---------------------------------------------------------------------
alter table public.payments drop constraint payments_purpose_check;
alter table public.payments add constraint payments_purpose_check check (purpose in ('course_enrolment', 'shop_order', 'fitness_programme'));
alter table public.payments drop constraint payments_service_check;
alter table public.payments add constraint payments_service_check check (service in ('education', 'shop', 'fitness'));

create or replace function private.can_admin_payment(p_service text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
      or (p_service = 'shop' and private.is_shop_admin())
      or (p_service = 'education' and private.is_education_admin())
      or (p_service = 'fitness' and private.is_fitness_admin());
$$;

create or replace function public.payment_start(
  p_user_id text, p_purpose text, p_target_id text, p_mode text)
returns table (
  payment_id text, amount numeric, currency text, description text,
  email text, display_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount numeric;
  v_currency text;
  v_description text;
  v_service text;
  v_target text;
  v_enrolment_status text;
  v_buyer uuid;
  v_for uuid;
begin
  if coalesce(p_user_id, '') = '' then
    perform private.deny('Sign in to pay.');
  end if;
  if p_mode not in ('sandbox', 'live') then
    perform private.deny('Unknown payment mode.');
  end if;

  if p_purpose = 'shop_order' then
    select o.total_amount, upper(coalesce(o.currency, 'UGX')), 'Sportech Shop order ' || o.order_number
      into v_amount, v_currency, v_description
      from public.orders o
     where o.id = p_target_id
       and o.customer_id = p_user_id
       and o.payment_status = 'unpaid'
       and o.order_status <> 'cancelled'
     for update;
    if not found then
      perform private.deny('This order cannot be paid online.');
    end if;
    v_service := 'shop';
    v_target := p_target_id;
  elsif p_purpose = 'course_enrolment' then
    select round(c.price_ugx), 'UGX', 'Sportech Education course: ' || coalesce(c.title, 'course')
      into v_amount, v_currency, v_description
      from public.courses c
     where c.id = p_target_id
       and c.publication_status = 'published';
    if not found then
      perform private.deny('This course is not available.');
    end if;
    if private.course_is_free(p_target_id) or coalesce(v_amount, 0) <= 0 then
      perform private.deny('This course is free: enrol directly.');
    end if;
    v_target := p_user_id || '_' || p_target_id;
    select e.status into v_enrolment_status
      from public.enrolments e where e.id = v_target for update;
    if v_enrolment_status = 'active' then
      perform private.deny('This course is already open for you.');
    end if;
    v_service := 'education';
  elsif p_purpose = 'fitness_programme' then
    -- '<programme id>' for oneself, or '<programme id>_<permission id>' for an own child.
    select pr.id into v_buyer from public.profiles pr where pr.app_uid = p_user_id;
    v_for := case when char_length(p_target_id) = 36 then v_buyer
                  when substr(p_target_id, 37, 1) = '_' then private.child_account_of(v_buyer, substr(p_target_id, 38)) end;
    if v_for is null then
      perform private.deny('You cannot buy this programme for this person.');
    end if;
    select p.price_ugx, 'UGX', 'Sportech Fitness programme: ' || p.name
      into v_amount, v_currency, v_description
      from public.fitness_programmes p
     where p.id::text = lower(left(p_target_id, 36)) and p.is_shown and p.status = 'approved';
    if not found then
      perform private.deny('This programme is not available.');
    end if;
    if v_amount <= 0 then
      perform private.deny('This programme is free: it cannot be paid.');
    end if;
    if private.has_fitness_access(v_for, lower(left(p_target_id, 36))::uuid) then
      perform private.deny('This programme is already open for this person.');
    end if;
    v_target := v_for || '_' || lower(left(p_target_id, 36));
    v_service := 'fitness';
  else
    perform private.deny('Unknown payment purpose.');
  end if;

  if exists (select 1 from public.payments p
              where p.purpose = p_purpose and p.target_id = v_target and p.status = 'paid') then
    perform private.deny('This has already been paid.');
  end if;

  update public.payments p set status = 'cancelled', updated_at = now()
   where p.purpose = p_purpose and p.target_id = v_target and p.status = 'pending';
  insert into public.payments (user_id, purpose, target_id, service, amount, currency, description, provider_mode)
  values (p_user_id, p_purpose, v_target, v_service, v_amount, v_currency, left(v_description, 100), p_mode)
  returning id into payment_id;

  amount := v_amount;
  currency := v_currency;
  description := left(v_description, 100);
  select pr.email, pr.display_name into email, display_name
    from public.profiles pr where pr.app_uid = p_user_id limit 1;
  return next;
end;
$$;

-- The payment is recorded first; when the programme cannot be opened (the person or the programme is
-- gone, or it was opened in another way meanwhile), it is marked, so an administrator refunds it.
create or replace function private.open_fitness_after_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.fitness_access (user_id, programme_id, source, payment_id)
    select u.id, p.id, 'payment', new.id
      from auth.users u, public.fitness_programmes p
     where u.id::text = left(new.target_id, 36) and p.id::text = substr(new.target_id, 38)
    on conflict (user_id, programme_id) do nothing;
  if not found then
    update public.payments set paid_after_cancel = true where id = new.id;
  end if;
  return null;
end;
$$;
revoke all on function private.open_fitness_after_payment() from public, anon, authenticated;
create trigger payments_open_fitness
  after update of status on public.payments
  for each row
  when (new.purpose = 'fitness_programme' and new.status = 'paid' and old.status not in ('paid', 'refund_requested'))
  execute function private.open_fitness_after_payment();

create or replace function private.apply_payment_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_number text;
begin
  if new.purpose = 'course_enrolment' then
    update public.enrolments e
       set status = 'cancelled',
           cancelled_at = now(),
           access_scope = null,
           paid_unit_ids = '[]'::jsonb,
           paid_amount_ugx = 0,
           paid_amount_usd = 0,
           paid_percentage = 0,
           payment_orders = coalesce(
             (select jsonb_agg(case when o->>'reference' = new.id
                                    then o || jsonb_build_object('status', 'refunded') else o end)
                from jsonb_array_elements(
                  case when jsonb_typeof(e.payment_orders) = 'array' then e.payment_orders else '[]'::jsonb end) o),
             '[]'::jsonb),
           updated_at = now()
     where e.id = new.target_id and e.user_id = new.user_id
     returning e.course_title into v_title;
    perform private.notify(new.user_id, 'education', 'payment_refunded',
      'Refund processed: ' || coalesce(v_title, 'your course'),
      'Your payment of ' || new.currency || ' ' || to_char(new.amount, 'FM999,999,999,990') ||
      ' has been refunded, so the course is closed. You can enrol again at any time.',
      'learner-dashboard', new.id);
  elsif new.purpose = 'fitness_programme' then
    delete from public.fitness_access a where a.payment_id = new.id;
  elsif new.purpose = 'shop_order' then
    update public.orders o
       set payment_status = 'refunded'
     where o.id = new.target_id and o.customer_id = new.user_id and o.payment_status = 'paid'
     returning o.order_number into v_number;
    perform private.notify(new.user_id, 'shop', 'payment_refunded',
      'Refund processed' || coalesce(' for order ' || v_number, ''),
      'Your payment of ' || new.currency || ' ' || to_char(new.amount, 'FM999,999,999,990') || ' has been refunded.',
      'shop-orders', new.id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Administrators: who has which paid programme, and "Mark as paid"
-- ---------------------------------------------------------------------
create or replace function public.fitness_access_list()
returns table (id uuid, programme_id uuid, programme_name text, person_name text, person_email text, source text, given_by_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.programme_id, p.name, pr.display_name, u.email::text, a.source,
         (select g.display_name from public.profiles g where g.app_uid = a.given_by), a.created_at
    from public.fitness_access a
    join public.fitness_programmes p on p.id = a.programme_id
    join auth.users u on u.id = a.user_id
    left join public.profiles pr on pr.id = a.user_id
   where private.is_fitness_admin()
   order by a.created_at desc
   limit 2000;
$$;

create or replace function public.fitness_give_access(p_programme uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not private.is_fitness_admin() then perform private.deny('Only a Fitness administrator can do this.'); end if;
  if not exists (select 1 from public.fitness_programmes p where p.id = p_programme and p.price_ugx > 0) then
    raise exception 'Please choose a paid programme.' using errcode = '22023';
  end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, ''))) and u.email_confirmed_at is not null;
  if v_user is null or not private.age_confirmed(v_user) then
    raise exception 'There is no confirmed Sportech account with this email address.' using errcode = '22023';
  end if;
  insert into public.fitness_access (user_id, programme_id, source, given_by) values (v_user, p_programme, 'admin', private.app_uid())
    on conflict (user_id, programme_id) do nothing;
  if not found then raise exception 'This person already has this programme.' using errcode = '22023'; end if;
end;
$$;

-- Only what an administrator gave. An online payment is taken back with a refund.
create or replace function public.fitness_take_access(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_fitness_admin() then perform private.deny('Only a Fitness administrator can do this.'); end if;
  delete from public.fitness_access a where a.id = p_id and a.source = 'admin';
  if not found then raise exception 'An online payment can only be reversed with a refund.' using errcode = '22023'; end if;
end;
$$;

revoke all on function public.fitness_access_list(), public.fitness_give_access(uuid, text), public.fitness_take_access(uuid) from public, anon, authenticated;
grant execute on function public.fitness_access_list(), public.fitness_give_access(uuid, text), public.fitness_take_access(uuid) to authenticated;
