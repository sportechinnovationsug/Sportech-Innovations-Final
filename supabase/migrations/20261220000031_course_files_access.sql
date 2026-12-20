-- Task 9.2: course files (storage bucket course-materials) follow the same
-- rule as lesson content. Paths: course-materials/<course_id>/<file> for
-- whole-course files, or course-materials/<course_id>/<lesson_id>/<file>
-- for one unit's files.
--   read:   course staff, or a learner who may open that course (and unit)
--   write:  course staff of that course only
--   delete: course staff of that course only

drop policy if exists "course-materials read" on storage.objects;
drop policy if exists "course-materials write" on storage.objects;
drop policy if exists "course-materials delete" on storage.objects;

create policy "course-materials read" on storage.objects for select
  using (bucket_id = 'course-materials'
         and (private.is_course_staff((storage.foldername(name))[1])
              or private.can_read_course_content(
                   (storage.foldername(name))[1],
                   (storage.foldername(name))[2])));

create policy "course-materials write" on storage.objects for insert
  with check (bucket_id = 'course-materials'
              and private.is_course_staff((storage.foldername(name))[1]));

create policy "course-materials delete" on storage.objects for delete
  using (bucket_id = 'course-materials'
         and private.is_course_staff((storage.foldername(name))[1]));
