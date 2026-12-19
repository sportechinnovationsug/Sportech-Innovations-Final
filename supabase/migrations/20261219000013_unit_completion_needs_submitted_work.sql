-- =====================================================================
-- A unit counts as completed only when its assessed work is submitted
-- (task 4.2b, part 1)
-- ---------------------------------------------------------------------
-- Before: the learner's browser decided when a unit was "completed" and
-- saved it, so the database (and the certificate check of task 4.2)
-- trusted whatever the browser said.
-- Now the database itself refuses to mark a unit completed until the
-- learner has submitted every assignment, quiz, test, project or question
-- that belongs to that unit. This matches the rule the learner dashboard
-- already applies before its "Mark Unit Completed" button turns on, so
-- honest learners see no change.
-- Readings, audio and videos are still reported by the browser: the
-- database cannot see whether someone really read or watched them.
-- A material without a unit belongs to the course's first unit, as on
-- the learner dashboard.
-- =====================================================================

create or replace function private.unit_assessments_submitted(
  p_user_id text, p_course_id text, p_lesson_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.learning_materials m
    where m.course_id = p_course_id
      and m.publication_status = 'published'
      and (m.approval_status is null or m.approval_status = 'approved')
      and (m.is_gradable is true
           or m.type in ('assignment', 'quiz', 'test', 'project', 'question'))
      and (
        nullif(m.lesson_id, '') = p_lesson_id
        or (nullif(m.lesson_id, '') is null
            and p_lesson_id = (
              select l.id from public.lessons l
              where l.course_id = p_course_id
                and l.publication_status is distinct from 'draft'
              order by l.sort_order nulls last, l.id
              limit 1))
      )
      and not exists (
        select 1 from public.submissions s
        where s.material_id = m.id and s.user_id = p_user_id
      )
  );
$$;

create or replace function private.guard_progress_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_backend() then return new; end if;
  if private.is_education_admin()
     and private.admin_has_education_service(private.course_service_id(new.course_id)) then
    return new;
  end if;
  if new.completion_status = 'completed'
     and (tg_op = 'INSERT' or old.completion_status is distinct from 'completed')
     and not private.unit_assessments_submitted(new.user_id, new.course_id, new.lesson_id) then
    perform private.deny('Submit every assignment and quiz in this unit before marking it completed.');
  end if;
  return new;
end;
$$;

drop trigger if exists progress_guard_completion on public.progress;
create trigger progress_guard_completion
  before insert or update on public.progress
  for each row execute function private.guard_progress_completion();
