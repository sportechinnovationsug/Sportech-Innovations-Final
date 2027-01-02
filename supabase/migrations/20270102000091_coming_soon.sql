-- "Coming soon" (owner's decision, 2 Jan 2027): a published course without lesson content is shown, but nobody can enrol,
-- pay or start a trial. It opens by itself with the first lesson content. Projects, tasks and quizzes alone do not count.

create or replace function private.course_ready(p_course_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    where l.course_id = p_course_id and l.publication_status is distinct from 'draft'
      and (btrim(coalesce(l.content, '')) <> '' or btrim(coalesce(l.reading_material, '')) <> ''
        or jsonb_path_exists(coalesce(l.topics, '[]'::jsonb), '$.**.content ? (@ != "")')
        or exists (select 1 from unnest(array[l.videos, l.books, l.resources, l.links]) x where jsonb_typeof(x) = 'array' and x <> '[]'::jsonb)))
  or exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id and m.publication_status = 'published' and m.type not in ('project', 'assignment', 'quiz')
      and (btrim(coalesce(m.content, '')) <> '' or coalesce(m.media_url, '') <> '' or coalesce(m.attachment_url, '') <> ''));
$$;
revoke all on function private.course_ready(text) from public, anon, authenticated;

-- Written by the database alone; what an application sends is replaced.
alter table public.courses add column lessons_ready boolean not null default false;
create or replace function private.set_lessons_ready()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.lessons_ready := private.course_ready(new.id);
  return new;
end $$;
revoke all on function private.set_lessons_ready() from public, anon, authenticated;
create trigger courses_lessons_ready before insert or update on public.courses for each row execute function private.set_lessons_ready();

create or replace function private.content_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_id text;
begin
  for v_id in select distinct x from unnest(array[case when tg_op <> 'DELETE' then new.course_id end, case when tg_op <> 'INSERT' then old.course_id end]) x where x is not null loop
    update public.courses c set lessons_ready = true where c.id = v_id and c.lessons_ready is distinct from private.course_ready(v_id);
  end loop;
  return null;
end $$;
revoke all on function private.content_changed() from public, anon, authenticated;
create trigger lessons_ready_lessons after insert or update or delete on public.lessons for each row execute function private.content_changed();
create trigger lessons_ready_materials after insert or update or delete on public.learning_materials for each row execute function private.content_changed();
update public.courses set lessons_ready = false;

-- Nobody starts a course that is not ready. People who are in it stay; an administrator can still add somebody.
do $patch$
declare
  r record;
  f text;
begin
  for r in select * from (values
    ('private.enrolment_self_insert_ok(text,text,text,numeric,numeric,numeric,jsonb)', $x$c.publication_status is distinct from 'draft')$x$, $x$c.publication_status is distinct from 'draft' and c.lessons_ready)$x$),
    ('private.guard_enrolment_update()', $x$c.publication_status = 'draft') then$x$, $x$(c.publication_status = 'draft' or not c.lessons_ready)) then$x$),
    ('public.payment_start(text,text,text,text)', $x$       and c.publication_status = 'published';$x$, $x$       and c.publication_status = 'published' and c.lessons_ready;$x$),
    ('public.monitor_launch()', $x$c.publication_status = 'published' and not exists (select 1 from public.lessons l where l.course_id = c.id)$x$, $x$c.publication_status = 'published' and not c.lessons_ready$x$)
  ) v(fn, old_text, new_text) loop
    f := pg_get_functiondef(r.fn::regprocedure);
    if (length(f) - length(replace(f, r.old_text, ''))) <> length(r.old_text) then raise exception '% is not as expected', r.fn; end if;
    execute replace(f, r.old_text, r.new_text);
  end loop;
end $patch$;
