-- Module projects (owner's rule, 31 Dec 2026): in every course the educator or an administrator enters five projects for each module,
-- about real work that fits the module. The learner chooses one of them, does it and hands it in. It carries 20 of the 100 marks.
-- A project is a learning material of the type 'project' that covers a whole module.

create table public.project_choices (
  user_id text not null,
  course_id text not null references public.courses (id) on delete cascade,
  module_id text not null,
  material_id text not null references public.learning_materials (id) on delete cascade,
  chosen_at timestamptz not null default now(),
  primary key (user_id, course_id, module_id)
);
create index project_choices_material_idx on public.project_choices (material_id);
create index project_choices_course_idx on public.project_choices (course_id);
alter table public.project_choices enable row level security;
revoke all on public.project_choices from public, anon, authenticated;
grant all on public.project_choices to service_role;
-- Read and written only through the functions below.
create trigger a_require_confirmed_age before insert on public.project_choices
  for each row execute function private.require_confirmed_age();

-- The projects of a module that learners can choose from.
create or replace function private.open_projects(p_course_id text, p_module_id text)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.learning_materials m
  where m.course_id = p_course_id and m.module_id = p_module_id and m.type = 'project' and m.publication_status = 'published'
    and (m.approval_status is null or m.approval_status = 'approved')
$$;

-- Never more than five in a module, and a project that somebody chose stays.
create or replace function private.guard_module_project()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.type = 'project' and old.module_id is not null
     and exists (select 1 from public.project_choices c where c.material_id = old.id)
     and exists (select 1 from public.courses c where c.id = old.course_id)
     and (tg_op = 'DELETE' or (new.type, new.course_id, new.module_id) is distinct from (old.type, old.course_id, old.module_id)
          or (old.publication_status = 'published' and new.publication_status is distinct from 'published')) then
    perform private.deny('A learner has chosen this project, so it must stay. You can still change its text.');
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.type = 'project' and new.module_id is not null and new.approval_status is distinct from 'rejected'
     and (tg_op = 'INSERT' or (new.type, new.course_id, new.module_id) is distinct from (old.type, old.course_id, old.module_id) or old.approval_status = 'rejected') then
    perform pg_advisory_xact_lock(hashtextextended('projects:' || new.course_id || ':' || new.module_id, 0));
    if (select count(*) from public.learning_materials m where m.course_id = new.course_id and m.module_id = new.module_id and m.type = 'project'
          and m.approval_status is distinct from 'rejected' and m.id <> new.id) >= 5 then
      perform private.deny('This module already has its five projects. Change one of them, or delete one first.');
    end if;
  end if;
  return new;
end;
$$;
create trigger learning_materials_guard_project
  before insert or update or delete on public.learning_materials
  for each row execute function private.guard_module_project();

-- The learner chooses, or changes the choice until something is handed in.
create or replace function public.choose_project(p_material_id text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  me text := private.app_uid();
  m public.learning_materials%rowtype;
begin
  if me is null or not private.is_signed_in() or not private.is_not_suspended() then perform private.deny('Please sign in to choose a project.'); end if;
  select * into m from public.learning_materials x where x.id = p_material_id;
  if not found or m.type <> 'project' or m.module_id is null or m.publication_status <> 'published'
     or (m.approval_status is not null and m.approval_status <> 'approved') then
    perform private.deny('This project is not available.');
  end if;
  if not private.has_active_enrolment(m.course_id) or not private.can_read_material(m.course_id, m.lesson_id, m.module_id) then
    perform private.deny('You can choose a project when the module is yours.');
  end if;
  if private.open_projects(m.course_id, m.module_id) < 5 then
    perform private.deny('The five projects of this module are not ready yet.');
  end if;
  if exists (select 1 from public.submissions s join public.learning_materials x on x.id = s.material_id
             where s.user_id = me and x.course_id = m.course_id and x.module_id = m.module_id and x.type = 'project' and x.id <> m.id) then
    perform private.deny('You have already handed in a project for this module, so you cannot change it any more.');
  end if;
  insert into public.project_choices (user_id, course_id, module_id, material_id) values (me, m.course_id, m.module_id, m.id)
  on conflict (user_id, course_id, module_id) do update set material_id = excluded.material_id, chosen_at = now();
end;
$$;

-- The projects that I chose: the ids of the materials.
create or replace function public.my_project_choices()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.material_id), '{}') from public.project_choices c where c.user_id = private.app_uid()
$$;

-- Only the project that was chosen can be handed in.
create or replace function private.guard_project_hand_in()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_trusted_backend()
     and exists (select 1 from public.learning_materials m where m.id = new.material_id and m.type = 'project' and m.module_id is not null)
     and not exists (select 1 from public.project_choices c where c.user_id = new.user_id and c.material_id = new.material_id) then
    perform private.deny('Choose this project first. Then you can hand it in.');
  end if;
  return new;
end;
$$;
create trigger submissions_guard_project before insert on public.submissions
  for each row execute function private.guard_project_hand_in();

-- Everything about one whole module is handed in: each assessment, and one project when the five are there.
create or replace function private.module_tasks_submitted(p_user_id text, p_course_id text, p_module_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id and m.module_id = p_module_id and m.type <> 'project' and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
      and not exists (select 1 from public.submissions s where s.material_id = m.id and s.user_id = p_user_id)
  ) and (private.open_projects(p_course_id, p_module_id) < 5 or exists (
    select 1 from public.submissions s join public.learning_materials m on m.id = s.material_id
    where s.user_id = p_user_id and m.course_id = p_course_id and m.module_id = p_module_id and m.type = 'project'
  ));
$$;

create or replace function private.module_assessments_submitted(p_user_id text, p_course_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from (select distinct l.module_id from public.lessons l
                   where l.course_id = p_course_id and l.module_id is not null and l.publication_status is distinct from 'draft') x
    where not private.module_tasks_submitted(p_user_id, p_course_id, x.module_id)
  );
$$;

-- As before, with one project instead of all of them.
create or replace function private.module_certificate_problem(p_user_id text, p_course_id text, p_module_id text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts integer;
  done integer;
  filled integer;
  tasks_done boolean;
begin
  if not exists (
    select 1 from public.enrolments e
    where e.user_id = p_user_id and e.course_id = p_course_id and e.status = 'active'
      and (e.access_scope is distinct from 'partial_units' or exists (
        select 1 from public.lessons l
        where l.course_id = p_course_id and l.module_id = p_module_id
          and jsonb_typeof(e.paid_unit_ids) = 'array' and e.paid_unit_ids ? l.id))
  ) then
    return 'You get this certificate when the module is yours: enrol, and pay for it if the course is not free.';
  end if;

  select count(*),
         count(*) filter (where exists (select 1 from public.progress p where p.user_id = p_user_id and p.course_id = l.course_id
                                          and p.lesson_id = l.id and p.completion_status = 'completed')),
         count(*) filter (where private.lesson_has_content(l.course_id, l.id)),
         bool_and(private.unit_assessments_submitted(p_user_id, l.course_id, l.id))
    into parts, done, filled, tasks_done
  from public.lessons l
  where l.course_id = p_course_id and l.module_id = p_module_id and l.publication_status is distinct from 'draft';

  if parts < 1 or filled < parts then return 'The content of this module is not complete yet.'; end if;
  if done < parts then return 'Complete every part of this module first.'; end if;
  if not tasks_done or not private.module_tasks_submitted(p_user_id, p_course_id, p_module_id) then
    return 'Hand in every task and the module assessment first.';
  end if;
  return private.not_passed(p_user_id, p_course_id, p_module_id);
end;
$$;

-- As before, and the choice of a project.
create or replace function private.delete_child(p_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.parent_requests;
begin
  select * into r from public.parent_requests q where q.id = p_id and q.status = 'closed' for update;
  if not found then return; end if;
  if r.child_app_uid is not null then
    delete from public.certificates where user_id = r.child_app_uid;
    delete from public.transcripts where user_id = r.child_app_uid;
    delete from public.submissions where user_id = r.child_app_uid;
    delete from public.project_choices where user_id = r.child_app_uid;
    delete from public.progress where user_id = r.child_app_uid;
    delete from public.course_interactions where student_id = r.child_app_uid;
    delete from public.live_session_messages where user_id = r.child_app_uid;
    delete from public.live_session_participants where user_id = r.child_app_uid;
    delete from public.live_session_rtc_peers where viewer_id = r.child_app_uid;
    delete from public.sportech_talk_messages where user_id = r.child_app_uid;
    delete from public.notifications where user_id = r.child_app_uid;
    delete from public.updates_signups where user_id = r.child_app_uid;
    delete from public.error_reports where user_id = r.child_app_uid;
    delete from public.enrolments where user_id = r.child_app_uid;
    delete from public.email_queue where user_id = r.child_app_uid;
  end if;
  delete from public.updates_signups where lower(email) = r.child_email;
  delete from public.enquiries where lower(email) = r.child_email;
  delete from auth.users where id = r.child_user_id;
  delete from public.email_queue where source_id = r.id;
  delete from public.parent_requests where id = r.id;
end;
$$;

revoke all on function private.open_projects(text, text), private.guard_module_project(), private.guard_project_hand_in(),
  private.module_tasks_submitted(text, text, text), private.module_assessments_submitted(text, text),
  private.module_certificate_problem(text, text, text), private.delete_child(text) from public, anon, authenticated;
revoke all on function public.choose_project(text), public.my_project_choices() from public, anon;
grant execute on function public.choose_project(text), public.my_project_choices() to authenticated;
