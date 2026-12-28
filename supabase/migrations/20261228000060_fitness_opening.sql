-- =====================================================================
-- Sportech Fitness, piece F17c: the opening.
--
-- APPLY ONLY ON THE OPENING DAY, right before the web app with FITNESS_IS_OPEN = true goes live.
--
-- private.can_see_fitness() decides in one place who may see Fitness. From now on: everyone, also
-- visitors without an account. What each person may do stays as it was: only shown and approved
-- programmes and shown tests are listed, paid days need the payment, a child needs the parent.
--
-- To close Fitness again: put "select private.is_fitness_admin();" back into this function.

create or replace function private.can_see_fitness()
returns boolean language sql stable set search_path = ''
as $$ select true; $$;

-- The Fitness home page follows the same switch.
drop policy site_content_select on public.site_content;
create policy site_content_select on public.site_content for select
  using (page_id <> 'fitness' or (select private.can_see_fitness()));
