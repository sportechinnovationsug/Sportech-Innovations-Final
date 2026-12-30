-- "Our Sports Offer" (sport_logos) is the one list of sports. Every change there reaches public.sports, which the
-- course form, Coaches page, menus, footer, Podcast and Shop read.
--
-- * A new logo adds the sport, or brings back a hidden one with the same name.
-- * Name, order and shown or hidden follow the logo. Descriptions and coaching topics written by hand stay.
-- * A deleted logo hides the sport. It is not deleted: courses keep pointing to it.
-- Products may name any sport, no longer only the nine Shop groups.

alter table public.sports add column logo_id text unique;

create or replace function private.sport_text(p_name text)
returns text language sql immutable set search_path = '' as $$
  select 'Learn to play, coach and officiate ' || lower(p_name) || '.'
$$;

create or replace function private.sync_sport_from_logo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(btrim(new.name), 140);
  v_id text := left(btrim(regexp_replace(lower(coalesce(new.name, '')), '[^a-z0-9]+', '-', 'g'), '-'), 60);
  s public.sports;
begin
  if v_name is null or v_name = '' then return new; end if;
  select * into s from public.sports where logo_id = new.id;
  if not found then
    select * into s from public.sports where logo_id is null and (lower(name) = lower(v_name) or id = v_id) order by (lower(name) = lower(v_name)) desc limit 1;
  end if;
  if s.id is not null then
    update public.sports set
      logo_id = new.id,
      name = v_name,
      description = case when s.description is null or s.description = private.sport_text(s.name) then private.sport_text(v_name) else s.description end,
      sort_order = new.sort_order,
      publication_status = case when new.is_active is false then 'draft' else 'published' end,
      updated_at = now()
    where id = s.id;
    return new;
  end if;
  -- The same sport twice in the offer is still one sport.
  if exists (select 1 from public.sports where lower(name) = lower(v_name)) then return new; end if;
  if v_id = '' or v_id in ('all', 'all-sports', 'no-sport') or exists (select 1 from public.sports where id = v_id) then
    v_id := 'sport-' || substr(md5(new.id), 1, 10);
  end if;
  insert into public.sports (id, slug, name, description, coaching_topics, key_competencies, publication_status, sort_order, logo_id)
  values (v_id, v_id, v_name, private.sport_text(v_name), '[]', '[]', case when new.is_active is false then 'draft' else 'published' end, new.sort_order, new.id);
  return new;
end $$;

create or replace function private.hide_sport_of_deleted_logo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.sports set publication_status = 'draft', logo_id = null, updated_at = now() where logo_id = old.id;
  return old;
end $$;

revoke all on function private.sync_sport_from_logo(), private.hide_sport_of_deleted_logo(), private.sport_text(text) from public, anon, authenticated;

create trigger sport_logos_sync_sport after insert or update of name, sort_order, is_active on public.sport_logos
  for each row execute function private.sync_sport_from_logo();
create trigger sport_logos_hide_sport after delete on public.sport_logos
  for each row execute function private.hide_sport_of_deleted_logo();

-- What is there now
update public.sport_logos set sort_order = sort_order;

alter table public.products drop constraint products_sport_check;
alter table public.products add constraint products_sport_check check (sport ~ '^[a-z0-9][a-z0-9_-]{0,79}$');
