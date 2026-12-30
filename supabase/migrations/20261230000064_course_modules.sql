-- Courses have modules: course > module > sub-module (a row in lessons) > topic > sub-topic.
-- A module belongs to one year and semester. Its sub-modules always have the same year and semester.
-- The numbers (Module 2, 2.1, 2.1.3) are not stored; the app counts them from the order.

create or replace function private.course_modules_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or case when jsonb_typeof(p) <> 'array' then false else
    jsonb_array_length(p) <= 80 and octet_length(p::text) <= 40000
    and not exists (
      select 1 from jsonb_array_elements(p) m
      where jsonb_typeof(m) <> 'object'
        or coalesce(m ->> 'id', '') !~ '^[A-Za-z0-9_-]{1,64}$'
        or char_length(btrim(coalesce(m ->> 'title', ''))) not between 1 and 160
        or char_length(btrim(coalesce(m ->> 'year', ''))) not between 1 and 40
        or char_length(btrim(coalesce(m ->> 'semester', ''))) not between 1 and 40
        or char_length(coalesce(m ->> 'code', '')) > 60)
    and (select count(*) = count(distinct m ->> 'id') from jsonb_array_elements(p) m)
  end
$$;

alter table public.courses add column modules jsonb;
alter table public.courses add constraint courses_modules_shape check (private.course_modules_ok(modules));
alter table public.lessons add column module_id text check (module_id is null or module_id ~ '^[A-Za-z0-9_-]{1,64}$');

-- Saves the modules, and the order and module of the sub-modules, in one step. The access rules of courses and
-- lessons decide who may do it (security invoker).
create or replace function public.save_course_structure(p_course_id text, p_modules jsonb, p_units jsonb default '[]')
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.course_modules_ok(p_modules) or p_modules is null or jsonb_typeof(p_units) is distinct from 'array' then
    raise exception 'Every module needs a name, a year and a semester.' using errcode = '22023';
  end if;
  update public.courses set modules = p_modules, updated_at = now() where id = p_course_id;
  if not found then
    raise exception 'You cannot change this course.' using errcode = '42501';
  end if;
  update public.lessons l set
    module_id = m.id,
    year = coalesce(m.year, l.year),
    semester = coalesce(m.semester, l.semester),
    sort_order = u.n,
    updated_at = now()
  from (select x ->> 'id' as id, x ->> 'moduleId' as module_id, n from jsonb_array_elements(p_units) with ordinality t(x, n)) u
  left join (select x ->> 'id' as id, x ->> 'year' as year, x ->> 'semester' as semester from jsonb_array_elements(p_modules) x) m on m.id = u.module_id
  where l.course_id = p_course_id and l.id = u.id;
  -- A sub-module that was not in the list follows its module too, and leaves a module that is gone.
  update public.lessons l set year = x ->> 'year', semester = x ->> 'semester'
  from jsonb_array_elements(p_modules) x
  where l.course_id = p_course_id and l.module_id = x ->> 'id'
    and (l.year, l.semester) is distinct from (x ->> 'year', x ->> 'semester');
  update public.lessons l set module_id = null
  where l.course_id = p_course_id and l.module_id is not null
    and not exists (select 1 from jsonb_array_elements(p_modules) x where x ->> 'id' = l.module_id);
end $$;

revoke all on function public.save_course_structure(text, jsonb, jsonb) from public, anon;
grant execute on function public.save_course_structure(text, jsonb, jsonb) to authenticated;
revoke all on function private.course_modules_ok(jsonb) from public;
grant execute on function private.course_modules_ok(jsonb) to anon, authenticated, service_role;
