-- EDU-32: course content (PDF notes, files, videos, audio) is for reading and watching in the app. Only the super admin
-- may download or print it, and the admins of Sportech Education whom the super admin gives this permission.
-- The guard on public.admins already lets an admin change nothing of the own row except the MFA mark, so nobody can
-- give this permission to themselves.

alter table public.admins add column if not exists can_download_content boolean not null default false;

comment on column public.admins.can_download_content is 'Given by the super admin: may download and print course content.';

create or replace function public.can_download_course_content()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin() or (
    private.is_education_admin() and exists (
      select 1 from public.admins a
      where a.id = private.app_uid()
        and a.can_download_content
        and (a.status is null or a.status = 'active')
    )
  );
$$;

revoke all on function public.can_download_course_content() from public, anon;
grant execute on function public.can_download_course_content() to authenticated;
