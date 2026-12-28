-- =====================================================================
-- Sportech Fitness, piece F16b: the "updates" sign-up at the bottom of the Fitness page.
--
-- Fitness gets its own list, read and cleaned by the Fitness administrators. Until Fitness opens,
-- only the people who can see Fitness can sign up (private.can_see_fitness, changed at the opening).

alter table public.updates_signups drop constraint updates_signups_service_check;
alter table public.updates_signups add constraint updates_signups_service_check
  check (service in ('education', 'podcast', 'shop', 'innovations', 'fitness'));

create or replace function private.can_admin_updates_signups(p_service text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
    or (p_service = 'education' and private.is_education_admin())
    or (p_service = 'podcast' and private.is_podcast_admin())
    or (p_service = 'shop' and private.is_shop_admin())
    or (p_service = 'innovations' and private.is_innovations_admin())
    or (p_service = 'fitness' and private.is_fitness_admin());
$$;

create or replace function public.subscribe_to_updates(p_email text, p_service text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned text := lower(trim(coalesce(p_email, '')));
begin
  if p_service is null or p_service not in ('education', 'podcast', 'shop', 'innovations', 'fitness')
     or (p_service = 'fitness' and not private.can_see_fitness()) then
    perform private.deny('Unknown Sportech service.');
  end if;
  if char_length(cleaned) not between 6 and 254
     or cleaned !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    perform private.deny('Please enter a valid email address.');
  end if;
  insert into public.updates_signups (email, service, user_id)
  values (cleaned, p_service, nullif(private.app_uid(), ''))
  on conflict (email, service) do nothing;
end;
$$;
