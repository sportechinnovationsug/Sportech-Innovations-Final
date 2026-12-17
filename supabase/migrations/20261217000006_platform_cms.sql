-- =====================================================================
-- Sportech Innovations platform & shared content
-- Firestore: enquiries, error_reports, site_content, site_branding,
-- partner_logos, sport_logos, innovations_nav, innovations_services,
-- news_categories, news_articles, company_categories, company_entries
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enquiries
-- ---------------------------------------------------------------------
create table public.enquiries (
  id text primary key default private.gen_id() check (private.is_valid_id(id)),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 1 and 120),
  phone text check (char_length(phone) <= 40),
  service_id text not null check (char_length(service_id) between 1 and 80),
  subject text check (char_length(subject) <= 160),
  user_type text check (char_length(user_type) <= 80),
  message text not null check (char_length(message) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'in_review', 'responded', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index enquiries_service_idx on public.enquiries (service_id);

alter table public.enquiries enable row level security;

-- PARITY GAP (S1-04): every active admin of any platform can read all enquiries.
create policy enquiries_select on public.enquiries for select
  using ((select private.is_active_admin()));
create policy enquiries_insert on public.enquiries for insert
  with check (status = 'new');
create policy enquiries_update on public.enquiries for update
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
create trigger enquiries_guard_identity
  before update on public.enquiries
  for each row execute function private.guard_immutable_columns('id', 'email', 'created_at');
create policy enquiries_delete on public.enquiries for delete
  using ((select private.is_active_admin()));

-- ---------------------------------------------------------------------
-- Error reports
-- ---------------------------------------------------------------------
create table public.error_reports (
  id text primary key check (private.is_valid_id(id)),
  title text not null check (char_length(title) between 1 and 200),
  severity text not null check (severity in ('error', 'warning', 'info')),
  status text not null check (status in ('open', 'in_progress', 'done')),
  user_message text not null check (char_length(user_message) <= 1000),
  technical_details text not null check (char_length(technical_details) <= 3000),
  how_to_fix text not null check (char_length(how_to_fix) <= 2000),
  location_label text,
  source text,
  error_code text,
  raw_error text check (char_length(raw_error) <= 2000),
  action_url text,
  page_url text,
  user_role text,
  user_email text,
  user_id text,
  viewport text,
  occurrence_count integer not null default 1 check (occurrence_count between 1 and 100000),
  admin_notes text,
  reported_to_developer boolean,
  reported_to_developer_at timestamptz,
  resolved_at timestamptz,
  resolved_by text,
  dedupe_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.error_reports enable row level security;

-- PARITY GAP (S1-04): every active admin can read every error report.
create policy error_reports_select on public.error_reports for select
  using ((select private.is_active_admin()));
create policy error_reports_insert on public.error_reports for insert
  with check (
    (select private.is_active_admin())
    or (
      status = 'open'
      and admin_notes is null and resolved_at is null and resolved_by is null
      and reported_to_developer is null and reported_to_developer_at is null
      and case when (select private.is_signed_in())
            then user_id is null or user_id = (select private.app_uid())
            else user_id is null and user_email is null
          end
    )
  );
create policy error_reports_update on public.error_reports for update
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
create trigger error_reports_guard_identity
  before update on public.error_reports
  for each row execute function private.guard_immutable_columns('id', 'created_at');
create policy error_reports_delete on public.error_reports for delete
  using ((select private.is_active_admin()));

-- ---------------------------------------------------------------------
-- Site pages (one row per page) & branding (one row per brand key)
-- ---------------------------------------------------------------------
create table public.site_content (
  page_id text primary key
    check (page_id in ('home', 'about', 'contact', 'innovations', 'podcast', 'shop')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table public.site_branding (
  id text primary key
    check (id in ('global', 'code-academy', 'coach-education', 'athlete-education', 'referees-academy',
                  'sportech-innovations', 'sportech-podcast', 'sportech-shop')),
  logo_url text not null check (char_length(logo_url) <= 450000),
  main_title text not null check (char_length(main_title) between 1 and 100),
  service_text text not null check (char_length(service_text) between 1 and 120),
  slogan text not null check (char_length(slogan) between 1 and 240),
  object_fit text check (object_fit in ('contain', 'cover', 'fill')),
  logo_scale numeric check (logo_scale between 0.5 and 3),
  offset_x numeric check (offset_x between -100 and 100),
  offset_y numeric check (offset_y between -100 and 100),
  dark_invert boolean,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.site_content enable row level security;
alter table public.site_branding enable row level security;

-- PARITY GAP (S1-05): Education admins can edit the parent platform pages.
create or replace function private.can_admin_site_page(p_page text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_page in ('home', 'about', 'contact', 'innovations')
          and (private.is_innovations_admin() or private.is_education_admin()))
      or (p_page = 'podcast' and private.is_podcast_admin())
      or (p_page = 'shop' and private.is_shop_admin());
$$;

create or replace function private.can_admin_brand_key(p_key text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_key in ('global', 'sportech-innovations')
          and (private.is_innovations_admin() or private.is_education_admin()))
      or (p_key in ('code-academy', 'coach-education', 'athlete-education', 'referees-academy')
          and private.admin_has_education_service(p_key))
      or (p_key = 'sportech-podcast' and private.is_podcast_admin())
      or (p_key = 'sportech-shop' and private.is_shop_admin());
$$;

create policy site_content_select on public.site_content for select using (true);
create policy site_content_write on public.site_content for all
  using (private.can_admin_site_page(page_id))
  with check (private.can_admin_site_page(page_id));

create policy site_branding_select on public.site_branding for select using (true);
create policy site_branding_write on public.site_branding for all
  using (private.can_admin_brand_key(id))
  with check (private.can_admin_brand_key(id));

-- ---------------------------------------------------------------------
-- Partner & sport logos
-- ---------------------------------------------------------------------
create table public.partner_logos (
  id text primary key check (private.is_valid_id(id)),
  name text not null check (char_length(name) between 1 and 120),
  logo_url text not null,
  sort_order numeric not null check (sort_order between 0 and 10000),
  is_active boolean not null,
  logo_scale numeric check (logo_scale between 0.5 and 3),
  offset_x numeric check (offset_x between -100 and 100),
  offset_y numeric check (offset_y between -100 and 100),
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.sport_logos (like public.partner_logos including all);

alter table public.partner_logos enable row level security;
alter table public.sport_logos enable row level security;

-- PARITY GAP (S1-05): Education admins can manage these parent-platform assets.
create policy partner_logos_select on public.partner_logos for select using (true);
create policy partner_logos_write on public.partner_logos for all
  using ((select private.is_innovations_admin()) or (select private.is_education_admin()))
  with check ((select private.is_innovations_admin()) or (select private.is_education_admin()));
create trigger partner_logos_guard_identity
  before update on public.partner_logos
  for each row execute function private.guard_immutable_columns('id', 'created_at');

create policy sport_logos_select on public.sport_logos for select using (true);
create policy sport_logos_write on public.sport_logos for all
  using ((select private.is_innovations_admin()) or (select private.is_education_admin()))
  with check ((select private.is_innovations_admin()) or (select private.is_education_admin()));
create trigger sport_logos_guard_identity
  before update on public.sport_logos
  for each row execute function private.guard_immutable_columns('id', 'created_at');

-- ---------------------------------------------------------------------
-- Innovations navigation & services showcase
-- ---------------------------------------------------------------------
create table public.innovations_nav (
  id text primary key check (private.is_valid_id(id)),
  label text not null,
  slug text not null,
  eyebrow text,
  headline text,
  summary text not null,
  body text not null,
  hero_image_url text,
  sub_items jsonb,
  gallery_slides jsonb,
  visual_cards jsonb,
  cta_label text,
  action_type text not null,
  target_value text,
  sort_order numeric not null,
  is_active boolean not null,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.innovations_services (
  id text primary key check (private.is_valid_id(id)),
  title text not null,
  tagline text not null,
  description text not null,
  badge_text text not null,
  status text not null,
  image_url text,
  cta_label text not null,
  action_type text not null,
  target_url text,
  is_featured boolean not null,
  sort_order numeric not null,
  is_active boolean not null,
  created_at timestamptz default now(),
  updated_at timestamptz
);

alter table public.innovations_nav enable row level security;
alter table public.innovations_services enable row level security;

create policy innovations_nav_select on public.innovations_nav for select using (true);
create policy innovations_nav_write on public.innovations_nav for all
  using ((select private.is_innovations_admin()))
  with check ((select private.is_innovations_admin()));

create policy innovations_services_select on public.innovations_services for select using (true);
create policy innovations_services_write on public.innovations_services for all
  using ((select private.is_innovations_admin()))
  with check ((select private.is_innovations_admin()));

-- ---------------------------------------------------------------------
-- Newsroom
-- ---------------------------------------------------------------------
create table public.news_categories (
  id text primary key check (private.is_valid_id(id)),
  name text not null,
  slug text not null,
  description text,
  sort_order numeric not null,
  is_active boolean not null,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.news_articles (
  id text primary key check (private.is_valid_id(id)),
  title text not null,
  slug text not null,
  template_type text not null,
  category_id text not null,
  category_name text not null,
  eyebrow text,
  summary text not null,
  body text not null,
  pull_quote text,
  highlights jsonb,
  cover_image_url text,
  image_caption text,
  author_name text not null,
  author_role text,
  read_time_minutes numeric not null,
  published_at_label text not null,
  target_platform text,
  cta_label text,
  external_url text,
  is_featured boolean not null,
  is_breaking boolean,
  publication_status text not null check (publication_status in ('published', 'draft')),
  sort_order numeric not null,
  created_by text,
  created_at timestamptz default now(),
  updated_at timestamptz
);

alter table public.news_categories enable row level security;
alter table public.news_articles enable row level security;

-- PARITY GAP (S1-05): Education admins can manage the newsroom.
create policy news_categories_select on public.news_categories for select using (true);
create policy news_categories_write on public.news_categories for all
  using ((select private.is_innovations_admin()) or (select private.is_education_admin()))
  with check ((select private.is_innovations_admin()) or (select private.is_education_admin()));
create trigger news_categories_guard_identity
  before update on public.news_categories
  for each row execute function private.guard_immutable_columns('id', 'created_at');

create policy news_articles_select on public.news_articles for select
  using (
    publication_status = 'published'
    or (select private.is_innovations_admin())
    or (select private.is_education_admin())
  );
create policy news_articles_write on public.news_articles for all
  using ((select private.is_innovations_admin()) or (select private.is_education_admin()))
  with check ((select private.is_innovations_admin()) or (select private.is_education_admin()));
create trigger news_articles_guard_identity
  before update on public.news_articles
  for each row execute function private.guard_immutable_columns('id', 'created_at');

-- ---------------------------------------------------------------------
-- Company portal (Super Admin only)
-- ---------------------------------------------------------------------
create table public.company_categories (
  id text primary key check (private.is_valid_id(id)),
  name text not null,
  slug text not null,
  eyebrow text,
  headline text,
  description text,
  sort_order numeric not null,
  is_active boolean not null,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table public.company_entries (
  id text primary key check (private.is_valid_id(id)),
  category_id text not null,
  category_name text not null,
  category_slug text not null,
  title text not null,
  subtitle text,
  badge_label text,
  meta_text text,
  summary text not null,
  body text not null,
  highlights jsonb,
  image_url text,
  contact_email text,
  contact_phone text,
  location_label text,
  cta_label text,
  action_type text,
  action_url text,
  is_featured boolean not null,
  publication_status text not null check (publication_status in ('published', 'draft')),
  sort_order numeric not null,
  created_by text,
  created_at timestamptz default now(),
  updated_at timestamptz
);

alter table public.company_categories enable row level security;
alter table public.company_entries enable row level security;

create policy company_categories_select on public.company_categories for select using (true);
create policy company_categories_write on public.company_categories for all
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
create trigger company_categories_guard_identity
  before update on public.company_categories
  for each row execute function private.guard_immutable_columns('id', 'created_at');

create policy company_entries_select on public.company_entries for select
  using (publication_status = 'published' or (select private.is_super_admin()));
create policy company_entries_write on public.company_entries for all
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
create trigger company_entries_guard_identity
  before update on public.company_entries
  for each row execute function private.guard_immutable_columns('id', 'created_at');

grant execute on all functions in schema private to anon, authenticated, service_role;
