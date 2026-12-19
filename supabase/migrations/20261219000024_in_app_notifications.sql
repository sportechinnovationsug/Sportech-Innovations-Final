-- Task 7.4: in-app notifications.
--
-- The database writes a notification when something happens to a person's course,
-- Podcast work or Shop order. Nobody can write notifications from the browser; each
-- person can read, mark as read and delete only their own. A person is never
-- notified about something they did themselves.

create table if not exists public.notifications (
  id text primary key default private.gen_id() check (private.is_valid_id(id)),
  user_id text not null check (char_length(user_id) between 1 and 128),
  service text not null check (service in ('education', 'podcast', 'shop', 'innovations')),
  kind text not null check (char_length(kind) between 1 and 60),
  title text not null check (char_length(title) between 1 and 160),
  body text check (char_length(body) <= 600),
  -- Where the bell sends the person, e.g. 'learner-dashboard', 'shop-orders', 'podcast-studio'.
  link text check (char_length(link) <= 80),
  source_id text check (char_length(source_id) <= 128),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select
  using (user_id = (select private.app_uid()));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update
  using (user_id = (select private.app_uid()))
  with check (user_id = (select private.app_uid()));

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete
  using (user_id = (select private.app_uid()));
-- No insert policy: only the database's own triggers below create notifications.

-- Only "read_at" may change on an existing notification.
create or replace function private.guard_notification_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.user_id, new.service, new.kind, new.title, coalesce(new.body, ''), coalesce(new.link, ''),
      coalesce(new.source_id, ''), new.created_at)
     is distinct from
     (old.id, old.user_id, old.service, old.kind, old.title, coalesce(old.body, ''), coalesce(old.link, ''),
      coalesce(old.source_id, ''), old.created_at) then
    perform private.deny('Only "mark as read" can be changed on a notification.');
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_guard_update on public.notifications;
create trigger notifications_guard_update
  before update on public.notifications
  for each row execute function private.guard_notification_update();

grant select, update, delete on public.notifications to authenticated;

-- Writes one notification, unless the person is the one who caused it.
create or replace function private.notify(
  p_user_id text, p_service text, p_kind text, p_title text, p_body text, p_link text, p_source_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_user_id = '' or p_user_id = private.app_uid() then
    return;
  end if;
  insert into public.notifications (user_id, service, kind, title, body, link, source_id)
  values (p_user_id, p_service, p_kind, left(p_title, 160), left(p_body, 600), p_link, p_source_id);
end;
$$;

revoke all on function private.notify(text, text, text, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Education: paid enrolment confirmed; graded work visible to the learner.
-- ---------------------------------------------------------------------
create or replace function private.notify_enrolment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending_payment' and new.status = 'active' then
    perform private.notify(new.user_id, 'education', 'enrolment_confirmed',
      'Payment confirmed: ' || coalesce(new.course_title, 'your course') || ' is unlocked',
      'You can now open all the lessons you paid for.', 'learner-dashboard', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists enrolments_notify on public.enrolments;
create trigger enrolments_notify
  after update of status on public.enrolments
  for each row execute function private.notify_enrolment_change();

create or replace function private.notify_submission_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_visible boolean := old.status in ('graded', 'revision_requested')
    and (old.grade_approval_status is null or old.grade_approval_status = 'approved');
  is_visible boolean := new.status in ('graded', 'revision_requested')
    and (new.grade_approval_status is null or new.grade_approval_status = 'approved');
begin
  if is_visible and not was_visible then
    if new.status = 'revision_requested' then
      perform private.notify(new.user_id, 'education', 'revision_requested',
        'Changes requested: ' || coalesce(new.material_title, 'your work'),
        coalesce(nullif(new.feedback, ''), 'Your educator asked you to improve and send it again.'),
        'learner-dashboard', new.id);
    else
      perform private.notify(new.user_id, 'education', 'work_graded',
        'Graded: ' || coalesce(new.material_title, 'your work')
          || coalesce(' (' || new.grade_letter || ')', ''),
        coalesce(nullif(new.feedback, ''), 'Open your dashboard to see your result.'),
        'learner-dashboard', new.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists submissions_notify on public.submissions;
create trigger submissions_notify
  after update of status, grade_approval_status on public.submissions
  for each row execute function private.notify_submission_change();

-- ---------------------------------------------------------------------
-- Podcast: work sent back or published; topic proposal decided.
-- ---------------------------------------------------------------------
create or replace function private.notify_podcast_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  what text := case when tg_table_name = 'sportech_talks' then 'Episode' else 'Highlight or poster' end;
begin
  if new.review_status = 'changes_requested' and old.review_status is distinct from 'changes_requested' then
    perform private.notify(new.created_by, 'podcast', 'podcast_sent_back',
      what || ' sent back: ' || coalesce(new.title, ''),
      coalesce(nullif(new.review_note, ''), 'The Podcast admin asked for changes.'),
      'podcast-studio', new.id);
  elsif new.publication_status = 'published' and old.publication_status is distinct from 'published' then
    perform private.notify(new.created_by, 'podcast', 'podcast_published',
      what || ' published: ' || coalesce(new.title, ''),
      'It is now live on Sportech Podcast.', 'podcast-studio', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists sportech_talks_notify on public.sportech_talks;
create trigger sportech_talks_notify
  after update of review_status, publication_status on public.sportech_talks
  for each row execute function private.notify_podcast_item_change();

drop trigger if exists sportech_talk_showcase_notify on public.sportech_talk_showcase;
create trigger sportech_talk_showcase_notify
  after update of review_status, publication_status on public.sportech_talk_showcase
  for each row execute function private.notify_podcast_item_change();

create or replace function private.notify_topic_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform private.notify(new.proposed_by, 'podcast', 'topic_' || new.status,
      case when new.status = 'approved' then 'Topic approved: ' else 'Topic not approved: ' end || coalesce(new.title, ''),
      nullif(new.admin_note, ''), 'podcast-studio', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists podcast_topic_proposals_notify on public.podcast_topic_proposals;
create trigger podcast_topic_proposals_notify
  after update of status on public.podcast_topic_proposals
  for each row execute function private.notify_topic_decision();

-- ---------------------------------------------------------------------
-- Shop: order paid, or its status changed by the Shop.
-- ---------------------------------------------------------------------
create or replace function private.notify_order_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  label text;
begin
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    perform private.notify(new.customer_id, 'shop', 'order_paid',
      'Payment received for order ' || new.order_number, 'Thank you. Your payment has been recorded.',
      'shop-orders', new.id);
  end if;
  if new.order_status is distinct from old.order_status then
    label := case new.order_status
      when 'confirmed' then 'confirmed'
      when 'processing' then 'being prepared'
      when 'dispatched' then case when new.fulfillment_type = 'pickup' then 'ready for pickup' else 'on its way' end
      when 'delivered' then case when new.fulfillment_type = 'pickup' then 'collected' else 'delivered' end
      when 'cancelled' then 'cancelled'
      else null end;
    if label is not null then
      perform private.notify(new.customer_id, 'shop', 'order_' || new.order_status,
        'Order ' || new.order_number || ' is ' || label,
        case when new.order_status <> 'cancelled' then null
             when new.payment_status = 'paid' then 'If you already paid, the Shop will contact you about a refund.'
             else 'You have not been charged.' end,
        'shop-orders', new.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_notify on public.orders;
create trigger orders_notify
  after update of payment_status, order_status on public.orders
  for each row execute function private.notify_order_change();
