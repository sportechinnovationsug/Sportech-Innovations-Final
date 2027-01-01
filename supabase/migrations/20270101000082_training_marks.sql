-- Industrial training is marked as Ugandan institutions do it (owner's request, 1 Jan 2027).
-- The seven requirements and their marks are those of the national certificate syllabus: attendance 10, work performance 25,
-- initiative 10, time management 10, discipline and safety 10, practical skills 20, written report 15.
-- The supervisor at the workplace gives 40 of them, the educator (academic supervisor) 45, and the report 15.
-- The lines are in src/utils/moduleProjects.ts too (tests/markingSheet.test.ts compares them).
-- No training had been marked with the old lines (supervisor, logbook, report, talk) when this was written. Stop if there is one now.
do $$ begin
  if exists (select 1 from public.submissions where marking ->> 'kind' = 'training') then
    raise exception 'A training is marked with the old sheet. Change that sheet first.';
  end if;
end $$;

create or replace function private.marking_line(p_kind text, p_key text)
returns numeric language sql immutable set search_path = '' as $$
  select case p_kind
    when 'project' then case p_key when 'plan' then 3 when 'skills' then 7 when 'work' then 4 when 'proof' then 2 when 'report' then 2 when 'talk' then 2 end
    when 'training' then case p_key when 'attendance' then 10 when 'time' then 10 when 'discipline' then 10 when 'initiative' then 10 when 'performance' then 25 when 'skills' then 20 when 'report' then 15 end
  end::numeric
$$;

-- As before, with the new lines of the training.
create or replace function private.marking_total(p_marking jsonb, p_max numeric, p_complete boolean)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  k text;
  line jsonb;
  mark numeric;
  total numeric := 0;
  kind text := coalesce(p_marking ->> 'kind', 'project');
  times numeric := p_max / case when kind = 'training' then 100 else 20 end;
begin
  if jsonb_typeof(p_marking) is distinct from 'object' or jsonb_typeof(p_marking -> 'lines') is distinct from 'object' or length(p_marking::text) > 9000
     or coalesce(jsonb_typeof(p_marking -> 'late'), 'boolean') <> 'boolean' or kind not in ('project', 'training') then
    raise exception 'This marking sheet is not complete.' using errcode = '22023';
  end if;
  for k, line in select key, value from jsonb_each(p_marking -> 'lines') loop
    if private.marking_line(kind, k) is null or coalesce(jsonb_typeof(line -> 'comment'), 'string') <> 'string' or coalesce(jsonb_typeof(line -> 'marks'), 'number') <> 'number' then
      raise exception 'This marking sheet is not right.' using errcode = '22023';
    end if;
    mark := (line ->> 'marks')::numeric;
    if mark is null then continue; end if;
    if mark < 0 or mark > private.marking_line(kind, k) * times or mark * 2 <> floor(mark * 2) then
      raise exception 'A line of the marking sheet has more marks than it can have, or a part smaller than a half.' using errcode = '22023';
    end if;
    total := total + mark;
  end loop;
  if p_complete and exists (select 1 from unnest(case when kind = 'training' then array['attendance', 'time', 'discipline', 'initiative', 'performance', 'skills', 'report'] else array['plan', 'skills', 'work', 'proof', 'report', 'talk'] end) x where p_marking -> 'lines' -> x ->> 'marks' is null) then
    raise exception 'Give marks on every line of the marking sheet.' using errcode = '22023';
  end if;
  -- Up to one week late: 2 marks of 20, or 10 of 100.
  if (p_marking ->> 'late')::boolean then total := greatest(0, total - p_max / 10); end if;
  return total;
end;
$$;

revoke all on function private.marking_line(text, text), private.marking_total(jsonb, numeric, boolean) from public, anon, authenticated;
