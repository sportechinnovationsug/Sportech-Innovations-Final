-- A course category can belong to two or three academies, not only to one or all.
--
-- service_ids holds the list for two or three; it is empty or null for "one" and "all", where
-- service_id says it as before. Readers that do not know the new column keep working.
-- Access does not change: everyone reads categories, only Education administrators write them.

alter table public.categories add column service_ids text[];

alter table public.categories add constraint categories_service_ids_known
  check (service_ids <@ array['code-academy', 'athlete-education', 'coach-education', 'referees-academy']);
