-- The marking sheet of a project (grading, step 3) and a place for marking guides that only staff can read.
-- The six lines and their marks are in src/utils/moduleProjects.ts too (tests/markingSheet.test.ts compares them).

alter table public.submissions add column marking jsonb;
comment on column public.submissions.marking is '{"lines": {"plan": {"marks": 2.5, "comment": "..."}, ...}, "late": true}: how the marks of a project were given.';

-- The marks of a line, for a project of 20 marks. A project of 100 marks (an ICT Project module) has five times as many.
create or replace function private.marking_line(p_key text)
returns numeric language sql immutable set search_path = '' as $$
  select case p_key when 'plan' then 3 when 'skills' then 7 when 'work' then 4 when 'proof' then 2 when 'report' then 2 when 'talk' then 2 end::numeric
$$;

-- Adds up a sheet. A wrong sheet is refused.
create or replace function private.marking_total(p_marking jsonb, p_max numeric, p_complete boolean)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  k text;
  line jsonb;
  mark numeric;
  total numeric := 0;
  times numeric := p_max / 20;
begin
  if jsonb_typeof(p_marking) is distinct from 'object' or jsonb_typeof(p_marking -> 'lines') is distinct from 'object' or length(p_marking::text) > 9000
     or coalesce(jsonb_typeof(p_marking -> 'late'), 'boolean') <> 'boolean' then
    raise exception 'This marking sheet is not complete.' using errcode = '22023';
  end if;
  for k, line in select key, value from jsonb_each(p_marking -> 'lines') loop
    if private.marking_line(k) is null or coalesce(jsonb_typeof(line -> 'comment'), 'string') <> 'string' or coalesce(jsonb_typeof(line -> 'marks'), 'number') <> 'number' then
      raise exception 'This marking sheet is not right.' using errcode = '22023';
    end if;
    mark := (line ->> 'marks')::numeric;
    if mark is null then continue; end if;
    if mark < 0 or mark > private.marking_line(k) * times or mark * 2 <> floor(mark * 2) then
      raise exception 'A line of the marking sheet has more marks than it can have, or a part smaller than a half.' using errcode = '22023';
    end if;
    total := total + mark;
  end loop;
  if p_complete and exists (select 1 from unnest(array['plan', 'skills', 'work', 'proof', 'report', 'talk']) x where p_marking -> 'lines' -> x ->> 'marks' is null) then
    raise exception 'Give marks on every line of the marking sheet.' using errcode = '22023';
  end if;
  -- Up to one week late: 2 marks of the 20.
  if (p_marking ->> 'late')::boolean then total := greatest(0, total - 2 * times); end if;
  return total;
end;
$$;

-- Only staff fill in a sheet, a project of a module is always marked with it, and the marks are its sum.
create or replace function private.guard_marking()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  is_project boolean;
begin
  if tg_op = 'INSERT' then
    if new.marking is not null and not private.is_trusted_backend() then perform private.deny('Only an educator can fill in the marking sheet.'); end if;
    return new;
  end if;
  if (new.marking, new.score, new.max_score, new.status) is not distinct from (old.marking, old.score, old.max_score, old.status) then return new; end if;
  if new.marking is distinct from old.marking and not private.is_trusted_backend()
     and not ((private.is_education_admin() and private.admin_has_education_service(old.service_id)) or private.educator_has_service(old.service_id)) then
    perform private.deny('Only an educator can fill in the marking sheet.');
  end if;
  if new.status not in ('graded', 'revision_requested') then return new; end if;
  is_project := exists (select 1 from public.learning_materials m where m.id = new.material_id and m.type = 'project' and m.module_id is not null);
  if new.marking is null then
    if is_project and new.status = 'graded' then perform private.deny('Mark this project with the marking sheet.'); end if;
    return new;
  end if;
  if new.max_score is null or new.max_score <= 0 or new.score is distinct from private.marking_total(new.marking, new.max_score, new.status = 'graded') then
    raise exception 'The marks are not the sum of the marking sheet.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger submissions_guard_marking before insert or update on public.submissions
  for each row execute function private.guard_marking();

-- Marking guides: how to mark one task, and model answers. Learners can never read them.
create table private.marking_guides (
  material_id text primary key references public.learning_materials (id) on delete cascade,
  guide text not null check (length(guide) between 1 and 20000),
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table private.marking_guides enable row level security;
revoke all on private.marking_guides from public, anon, authenticated;

create or replace function public.get_marking_guides(p_material_ids text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(g.material_id, g.guide), '{}'::jsonb)
  from private.marking_guides g join public.learning_materials m on m.id = g.material_id
  where g.material_id = any(p_material_ids) and private.is_course_staff(m.course_id);
$$;

-- Whoever may change the task may write its guide. An empty text takes the guide away.
create or replace function public.save_marking_guide(p_material_id text, p_guide text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  m public.learning_materials%rowtype;
begin
  select * into m from public.learning_materials x where x.id = p_material_id;
  if not found or not private.is_signed_in() or not private.is_not_suspended() or not (
       (private.is_education_admin() and private.admin_has_education_service(m.service_id))
       or (private.educator_has_service(m.service_id) and m.submitted_by_id = private.app_uid())) then
    perform private.deny('You can write a marking guide only for your own tasks.');
  end if;
  if btrim(coalesce(p_guide, '')) = '' then
    delete from private.marking_guides where material_id = p_material_id;
    return;
  end if;
  if length(p_guide) > 20000 then raise exception 'This marking guide is too long.' using errcode = '22023'; end if;
  insert into private.marking_guides (material_id, guide, updated_by) values (p_material_id, btrim(p_guide), private.app_uid())
  on conflict (material_id) do update set guide = excluded.guide, updated_at = now(), updated_by = excluded.updated_by;
end;
$$;

revoke all on function private.marking_line(text), private.marking_total(jsonb, numeric, boolean), private.guard_marking() from public, anon, authenticated;
revoke all on function public.get_marking_guides(text[]), public.save_marking_guide(text, text) from public, anon;
grant execute on function public.get_marking_guides(text[]), public.save_marking_guide(text, text) to authenticated;
