-- The emails about a course request name the modules and their price, instead of the fee of the whole course.
-- Names and prices are read from the course. Of what the browser sent, only the ids of the chosen parts count,
-- and the amount when the modules have no prices of their own.

create function private.course_email_details(p_enrolment_id text, p_kind text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.enrolments;
  c public.courses;
  v_name text;
  v_order jsonb;
  v_ids jsonb;
  v_more boolean;
  v_whole boolean;
  v_modules jsonb;
  v_priced boolean;
  v_sent numeric;
  v_amount numeric;
  v_opened boolean := p_kind = 'course_opened';
begin
  select * into e from public.enrolments x where x.id = p_enrolment_id;
  if not found then return null; end if;
  select * into c from public.courses x where x.id = e.course_id;
  if not found then return null; end if;
  select coalesce(p.display_name, '') into v_name from public.profiles p where p.app_uid = e.user_id;

  -- The order that the email is about: the newest one that was asked for, or that was paid.
  select o into v_order
    from jsonb_array_elements(case when jsonb_typeof(e.payment_orders) = 'array' then e.payment_orders else '[]'::jsonb end) with ordinality t(o, n)
   where jsonb_typeof(o) = 'object' and o ->> 'status' = case when v_opened then 'paid' else 'requested' end
   order by case when v_opened then o ->> 'paidAt' end desc nulls last, n desc limit 1;
  v_ids := case when jsonb_typeof(v_order -> 'unitIds') = 'array' then v_order -> 'unitIds' else '[]'::jsonb end;
  v_more := case when v_opened
    then jsonb_typeof(e.paid_unit_ids) = 'array' and v_order is not null and v_order ->> 'reference' is null
         and exists (select 1 from jsonb_array_elements_text(e.paid_unit_ids) x where not v_ids ? x)
    else e.status = 'active' end;
  v_whole := not v_more and (v_order is null or v_order ->> 'scope' is distinct from 'partial_units');

  if not v_whole then
    with m as (
      select x, row_number() over (order by
          coalesce(substring(x ->> 'year' from '[0-9]{1,6}')::integer, 999), x ->> 'year',
          coalesce(substring(x ->> 'semester' from '[0-9]{1,6}')::integer, 999), x ->> 'semester', n) as no
        from jsonb_array_elements(coalesce(c.modules, '[]'::jsonb)) with ordinality t(x, n)
    ), chosen as (
      select distinct l.module_id, case when l.module_id is null then l.id end as id, case when l.module_id is null then l.title end as title
        from public.lessons l where l.course_id = c.id and v_ids ? l.id
    )
    select jsonb_agg(jsonb_build_object('name', case when m.x is null then chosen.title else 'Module ' || m.no || ': ' || (m.x ->> 'title') end,
                                        'priceUgx', m.x -> 'priceUgx') order by m.no nulls last, chosen.title),
           coalesce(bool_and(m.x ? 'priceUgx'), false), sum((m.x ->> 'priceUgx')::numeric)
      into v_modules, v_priced, v_amount
      from chosen left join m on m.x ->> 'id' = chosen.module_id;
    -- Prices count only when every module of the course has one, as in the app.
    v_priced := v_priced and not exists (select 1 from jsonb_array_elements(coalesce(c.modules, '[]'::jsonb)) x where not x ? 'priceUgx');
  end if;

  v_sent := case when jsonb_typeof(v_order -> 'amountUgx') = 'number' then (v_order ->> 'amountUgx')::numeric end;
  v_amount := case
    when v_opened then coalesce(v_sent, e.paid_amount_ugx)
    when v_whole then case when e.status = 'pending_payment' then c.price_ugx end
    when v_priced then v_amount
    when v_sent > 0 and v_sent <= c.price_ugx then v_sent end;

  return jsonb_build_object('courseTitle', c.title, 'learnerName', coalesce(v_name, ''), 'moreUnits', v_more, 'whole', v_whole, 'amountUgx', v_amount)
    || case when v_modules is null then '{}'::jsonb
            when v_priced and not v_opened then jsonb_build_object('modules', v_modules)
            else jsonb_build_object('modules', (select jsonb_agg(x - 'priceUgx' order by n) from jsonb_array_elements(v_modules) with ordinality t(x, n))) end;
end $$;
revoke all on function private.course_email_details(text, text) from public, anon, authenticated;

create or replace function private.queue_email(p_kind text, p_source_id text, p_user_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_user_id, '') = '' or coalesce(p_source_id, '') = '' then return; end if;
  -- Once a day about the same thing. A learner may ask for one module after another, so a few times for a course.
  if (select count(*) from public.email_queue q
       where q.source_id = p_source_id and q.kind = p_kind and q.created_at > now() - interval '1 day')
     >= (case when p_kind in ('course_requested', 'course_opened', 'owner_course') then 5 else 1 end) then
    return;
  end if;
  if (select count(*) from public.email_queue q
       where q.user_id = p_user_id and q.created_at > now() - interval '1 day') >= 20 then
    return;
  end if;
  insert into public.email_queue (kind, source_id, user_id) values (p_kind, p_source_id, p_user_id);
exception when others then
  raise warning 'email not queued (%): %', p_kind, sqlerrm;
end;
$$;

-- As before; only the part about courses changed.
create or replace function public.email_queue_take(p_limit integer default 10)
returns table (id text, kind text, to_email text, details jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.email_queue;
  v_email text;
  v_details jsonb;
  v_room integer;
begin
  delete from public.email_queue e where e.created_at < now() - interval '90 days';
  perform private.clean_parent_requests();
  -- Old news is not sent late, e.g. after the email password was missing for some days.
  update public.email_queue e set status = 'skipped', last_error = 'too old'
   where e.status in ('waiting', 'sending') and e.created_at < now() - interval '2 days';
  update public.email_queue e set status = 'failed'
   where e.status = 'sending' and e.attempts >= 5 and e.next_try_at <= now();

  -- Gmail allows about 500 emails a day, shared with the sign-in emails: keep room for those.
  select 300 - count(*) into v_room from public.email_queue e where e.sent_at > now() - interval '1 day';

  for q in
    select * from public.email_queue e
     where e.status in ('waiting', 'sending') and e.next_try_at <= now() and e.attempts < 5
     order by e.created_at, e.id
     limit greatest(0, least(p_limit, 20, v_room))
     for update skip locked
  loop
    v_email := null;
    v_details := null;
    if q.kind like 'parent\_%' or q.kind in ('owner_parent', 'child_grown') then
      select jsonb_build_object('parentName', coalesce(r.parent_name, ''), 'childName', coalesce(r.child_name, ''),
                                'childEmail', coalesce(r.child_email, ''), 'closeReason', coalesce(r.close_reason, ''),
                                'validUntil', r.valid_until, 'deleteOn', r.closed_at + interval '30 days'),
             case when q.kind like 'parent\_%' then r.parent_email
                  when q.kind = 'child_grown' then (select u.email from auth.users u where u.id = r.child_user_id) end
        into v_details, v_email
        from public.parent_requests r where r.id = q.source_id;
    elsif q.kind in ('owner_question', 'question_received') then
      -- The confirmation holds nothing that the visitor wrote. A safety concern is read only in the
      -- admin pages, so the email to Sportech says only that one is waiting.
      select case
               when q.kind = 'question_received' then '{}'::jsonb
               when e.subject ilike 'Help: Safety and privacy%' then jsonb_build_object('safety', true)
               else jsonb_build_object('name', e.name, 'email', e.email, 'phone', coalesce(e.phone, ''),
                                       'subject', coalesce(e.subject, ''), 'message', e.message)
             end || case when q.kind = 'owner_question' and (
                      select count(*) from public.email_queue b
                       where b.kind = 'owner_question' and b.created_at > q.created_at - interval '1 day'
                         and b.created_at <= q.created_at) >= 30
                    then jsonb_build_object('lastToday', true) else '{}'::jsonb end,
             case when q.kind = 'question_received' then e.email end
        into v_details, v_email
        from public.enquiries e where e.id = q.source_id;
    elsif q.kind in ('fitness_paid', 'fitness_refunded', 'owner_fitness') then
      -- The id of the payment. childName: the child of the person who paid, never sent to anyone else.
      select jsonb_build_object('programmeId', substr(y.target_id, 38), 'programme', coalesce(p.name, replace(y.description, 'Sportech Fitness programme: ', '')),
                                'amountUgx', y.amount, 'test', y.provider_mode <> 'live', 'refundNeeded', y.paid_after_cancel,
                                'name', coalesce(b.display_name, ''))
             || case when q.kind <> 'owner_fitness' then jsonb_build_object('childName', (
                  select r.child_name from public.parent_requests r
                   where r.parent_user_id = b.id and r.child_user_id::text = left(y.target_id, 36) limit 1)) else '{}'::jsonb end
        into v_details
        from public.payments y
        left join public.profiles b on b.app_uid = y.user_id
        left join public.fitness_programmes p on p.id::text = substr(y.target_id, 38)
       where y.id = q.source_id and (q.kind <> 'fitness_refunded' or y.status = 'refunded');
    elsif q.kind = 'fitness_given' then
      select jsonb_build_object('programmeId', p.id, 'programme', p.name, 'name', coalesce(b.display_name, ''))
        into v_details
        from public.fitness_access a
        join public.fitness_programmes p on p.id = a.programme_id
        left join public.profiles b on b.id = a.user_id
       where a.id::text = q.source_id;
    elsif q.kind in ('fitness_waiting', 'fitness_approved', 'fitness_returned') then
      -- '<programme id>' or '<programme id>_<checker>'. Only when it is still so: old news is not sent.
      select jsonb_build_object('programmeId', p.id, 'programme', p.name, 'checkedBy', coalesce(p.checked_by_name, ''),
                                'note', case when q.kind = 'fitness_returned' then coalesce(p.check_note, '') else '' end)
        into v_details
        from public.fitness_programmes p
       where p.id::text = left(q.source_id, 36) and p.status = substr(q.kind, 9);
    elsif q.kind like 'order\_%' or q.kind = 'owner_order' then
      select jsonb_build_object(
          'orderNumber', o.order_number, 'customerName', o.customer_name, 'customerPhone', o.customer_phone,
          'items', o.items::jsonb, 'subtotal', o.subtotal, 'deliveryFee', o.delivery_fee,
          'totalAmount', o.total_amount, 'fulfillmentType', o.fulfillment_type,
          'deliveryAddress', o.delivery_address, 'district', o.district,
          'pickupLocationName', o.pickup_location_name, 'pickupLocationAddress', o.pickup_location_address,
          'paid', o.payment_status in ('paid', 'refunded'))
        into v_details
        from public.orders o where o.id = q.source_id;
    else
      v_details := private.course_email_details(q.source_id, q.kind);
    end if;

    if q.kind not like 'owner\_%' and q.kind not like 'parent\_%' and q.kind not in ('child_grown', 'question_received') then
      select u.email into v_email
        from public.profiles p join auth.users u on u.id = p.id
       where p.app_uid = q.user_id and u.email_confirmed_at is not null;
    end if;

    if v_details is null or (q.kind not like 'owner\_%' and v_email is null) then
      update public.email_queue e set status = 'skipped',
             last_error = case when v_details is null then 'no longer needed or not found' else 'no confirmed email' end
       where e.id = q.id;
      continue;
    end if;
    -- If the server stops half-way, the email is tried again after 10 minutes.
    update public.email_queue e
       set status = 'sending', attempts = e.attempts + 1, next_try_at = now() + interval '10 minutes'
     where e.id = q.id;
    id := q.id; kind := q.kind; to_email := v_email; details := v_details;
    return next;
  end loop;
end;
$$;
