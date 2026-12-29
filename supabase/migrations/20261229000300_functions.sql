-- =============================================================================
-- Functions & triggers: profile bootstrap, audit logging, RSVP notifications,
-- duplicate_invitation(), dashboard_stats().
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Profile bootstrap. Public sign-up is disabled, so users are only created by
-- the owner (Supabase dashboard / CLI). The platform owner's email becomes
-- super_admin automatically; every other account is a 'viewer' with NO
-- admin access (the app denies non-admins).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, role)
  values (
    new.id,
    coalesce(new.email, ''),
    case when lower(coalesce(new.email, '')) = 'myspecialday.invitation@gmail.com'
         then 'super_admin'::public.app_role
         else 'viewer'::public.app_role end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Audit logging
-- ---------------------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old           jsonb;
  v_new           jsonb;
  v_row           jsonb;
  v_diff          jsonb;
  v_action        text;
  v_entity_id     uuid;
  v_invitation_id uuid;
  v_label         text;
  v_noun          text;
  v_verb          text;
  v_actor         uuid := auth.uid();
  v_actor_email   text;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);

  v_entity_id := nullif(v_row ->> 'id', '')::uuid;
  v_invitation_id := case
    when tg_table_name = 'invitations' then v_entity_id
    else nullif(v_row ->> 'invitation_id', '')::uuid
  end;

  if tg_op = 'INSERT' then
    v_action := 'create';
  elsif tg_op = 'DELETE' then
    v_action := 'delete';
  else
    select jsonb_object_agg(k.key, jsonb_build_object('from', v_old -> k.key, 'to', v_new -> k.key))
      into v_diff
    from jsonb_object_keys(v_new) as k(key)
    where k.key not in ('updated_at', 'created_at')
      and (v_old -> k.key) is distinct from (v_new -> k.key);

    if v_diff is null then
      return null; -- nothing meaningful changed
    end if;

    v_action := 'update';
    if tg_table_name = 'invitations' then
      if old.deleted_at is null and new.deleted_at is not null then
        v_action := 'soft_delete';
      elsif old.deleted_at is not null and new.deleted_at is null then
        v_action := 'restore';
      elsif old.status is distinct from new.status then
        v_action := case new.status::text
          when 'published' then 'publish'
          when 'archived'  then 'archive'
          else case when old.status::text = 'archived' then 'unarchive' else 'unpublish' end
        end;
      end if;
    end if;
  end if;

  v_noun := case tg_table_name
    when 'invitations'      then 'Invitation'
    when 'guests'           then 'Guest'
    when 'rsvp_responses'   then 'RSVP'
    when 'event_categories' then 'Category'
    else tg_table_name
  end;
  v_label := coalesce(v_row ->> 'title', v_row ->> 'name', v_row ->> 'respondent_name', '');
  v_verb := case v_action
    when 'create'      then 'created'
    when 'update'      then 'updated'
    when 'delete'      then 'deleted'
    when 'soft_delete' then 'moved to trash'
    when 'restore'     then 'restored'
    when 'publish'     then 'published'
    when 'archive'     then 'archived'
    when 'unarchive'   then 'unarchived'
    when 'unpublish'   then 'unpublished'
    else v_action
  end;

  if v_actor is not null then
    select u.email into v_actor_email from auth.users u where u.id = v_actor;
  end if;

  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, invitation_id, summary, diff)
  values (
    v_actor,
    v_actor_email,
    v_action,
    tg_table_name,
    v_entity_id,
    v_invitation_id,
    case
      when tg_table_name = 'rsvp_responses' and tg_op = 'INSERT' and v_row ->> 'source' = 'guest'
        then format('RSVP received from "%s" (%s)', v_label, v_row ->> 'attendance')
      else format('%s "%s" %s', v_noun, v_label, v_verb)
    end,
    v_diff
  );
  return null;
end;
$$;

create trigger invitations_audit
  after insert or update or delete on public.invitations
  for each row execute function public.audit_row_change();
create trigger guests_audit
  after insert or update or delete on public.guests
  for each row execute function public.audit_row_change();
create trigger rsvp_responses_audit
  after insert or update or delete on public.rsvp_responses
  for each row execute function public.audit_row_change();
create trigger event_categories_audit
  after insert or update or delete on public.event_categories
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Notify admins about guest RSVPs
-- ---------------------------------------------------------------------------
create or replace function public.notify_new_rsvp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.source = 'guest' then
    insert into public.notifications (invitation_id, type, title, body, payload)
    values (
      new.invitation_id,
      'rsvp.new',
      format('New RSVP from %s', new.respondent_name),
      format('%s - %s guest(s)', initcap(new.attendance::text), new.attendee_count),
      jsonb_build_object('rsvp_id', new.id, 'attendance', new.attendance, 'attendee_count', new.attendee_count)
    );
  end if;
  return null;
end;
$$;
create trigger rsvp_responses_notify
  after insert on public.rsvp_responses
  for each row execute function public.notify_new_rsvp();

-- ---------------------------------------------------------------------------
-- duplicate_invitation: copies details, theme, sections, program, RSVP
-- settings and media usage links. NEVER copies guests or RSVP responses.
-- Runs in the caller's single transaction (a function call is atomic).
-- ---------------------------------------------------------------------------
create or replace function public.duplicate_invitation(src uuid, new_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src     public.invitations;
  v_new_id  uuid;
  v_sec     record;
  v_new_sec uuid;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can duplicate invitations' using errcode = '42501';
  end if;

  select * into v_src from public.invitations where id = src and deleted_at is null;
  if not found then
    raise exception 'Invitation % not found', src using errcode = 'P0002';
  end if;

  if new_slug is null or new_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(new_slug) not between 3 and 80 then
    raise exception 'Invalid slug "%"', new_slug using errcode = '22023';
  end if;

  insert into public.invitations (slug, title, category_id, template_id, status, visibility, owner_id)
  values (
    new_slug,
    left(v_src.title || ' (Copy)', 160),
    v_src.category_id,
    v_src.template_id,
    'draft',
    v_src.visibility,
    auth.uid()
  )
  returning id into v_new_id;

  insert into public.event_details (
    invitation_id, event_label, celebrant_name, couple_name_1, couple_name_2, host_names, message,
    start_at, end_at, time_zone, venue_name, address, maps_url, latitude, longitude, dress_code, instructions)
  select v_new_id, event_label, celebrant_name, couple_name_1, couple_name_2, host_names, message,
    start_at, end_at, time_zone, venue_name, address, maps_url, latitude, longitude, dress_code, instructions
  from public.event_details where invitation_id = src;

  insert into public.theme_settings (
    invitation_id, palette, font_pair_preset, advanced_typography, background, button_style, animation_level, decorations)
  select v_new_id, palette, font_pair_preset, advanced_typography, background, button_style, animation_level, decorations
  from public.theme_settings where invitation_id = src;

  insert into public.rsvp_settings (
    invitation_id, enabled, deadline, max_per_guest, allow_plus_one, attendance_options, require_guest_code,
    custom_questions, meal_options, collect_email, collect_phone, collect_meal, collect_dietary, collect_requests, collect_message)
  select v_new_id, enabled, deadline, max_per_guest, allow_plus_one, attendance_options, require_guest_code,
    custom_questions, meal_options, collect_email, collect_phone, collect_meal, collect_dietary, collect_requests, collect_message
  from public.rsvp_settings where invitation_id = src;

  -- sections (+ their section-scoped media usages, remapped to new section ids)
  for v_sec in
    select * from public.invitation_sections where invitation_id = src order by sort_order, created_at
  loop
    insert into public.invitation_sections (invitation_id, type, title, sort_order, is_visible, content)
    values (v_new_id, v_sec.type, v_sec.title, v_sec.sort_order, v_sec.is_visible, v_sec.content)
    returning id into v_new_sec;

    insert into public.media_usages (media_id, invitation_id, section_id, role, sort_order, crop, focal_point, caption_override)
    select media_id, v_new_id, v_new_sec, role, sort_order, crop, focal_point, caption_override
    from public.media_usages where invitation_id = src and section_id = v_sec.id;
  end loop;

  -- invitation-level media usages
  insert into public.media_usages (media_id, invitation_id, section_id, role, sort_order, crop, focal_point, caption_override)
  select media_id, v_new_id, null, role, sort_order, crop, focal_point, caption_override
  from public.media_usages where invitation_id = src and section_id is null;

  insert into public.program_items (invitation_id, starts_at, time_label, title, description, location, image_media_id, sort_order)
  select v_new_id, starts_at, time_label, title, description, location, image_media_id, sort_order
  from public.program_items where invitation_id = src;

  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, invitation_id, summary, diff)
  values (
    auth.uid(),
    (select email from auth.users where id = auth.uid()),
    'duplicate', 'invitations', v_new_id, v_new_id,
    format('Invitation "%s" duplicated as "%s"', v_src.title, new_slug),
    jsonb_build_object('source_id', src, 'source_slug', v_src.slug)
  );

  return v_new_id;
end;
$$;

revoke all on function public.duplicate_invitation(uuid, text) from public, anon;
grant execute on function public.duplicate_invitation(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- dashboard_stats: real counts for the admin dashboard
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can view dashboard statistics' using errcode = '42501';
  end if;

  with live as (
    select * from public.invitations where deleted_at is null
  ),
  active_rsvp as (
    select r.* from public.rsvp_responses r
    join live i on i.id = r.invitation_id
    where r.deleted_at is null
  ),
  live_guests as (
    select g.* from public.guests g join live i on i.id = g.invitation_id
  )
  select jsonb_build_object(
    'invitations_total',     (select count(*) from live),
    'invitations_published', (select count(*) from live where status = 'published'),
    'invitations_draft',     (select count(*) from live where status = 'draft'),
    'invitations_archived',  (select count(*) from live where status = 'archived'),
    'invitations_trashed',   (select count(*) from public.invitations where deleted_at is not null),
    'upcoming_events',       (select count(*) from live i join public.event_details d on d.invitation_id = i.id
                               where i.status <> 'archived' and d.start_at >= now()),
    'guests_total',          (select count(*) from live_guests),
    'guests_checked_in',     (select count(*) from live_guests where checked_in_at is not null),
    'guests_pending',        (select count(*) from live_guests g
                               where not exists (select 1 from active_rsvp r where r.guest_id = g.id)),
    'rsvp_total',            (select count(*) from active_rsvp),
    'rsvp_accepted',         (select count(*) from active_rsvp where attendance = 'accept'),
    'rsvp_declined',         (select count(*) from active_rsvp where attendance = 'decline'),
    'rsvp_maybe',            (select count(*) from active_rsvp where attendance = 'maybe'),
    'attendees_confirmed',   (select coalesce(sum(attendee_count), 0) from active_rsvp where attendance = 'accept'),
    'media_files',           (select count(*) from public.media_files),
    'media_bytes',           (select coalesce(sum(size_bytes), 0) from public.media_files),
    'notifications_unread',  (select count(*) from public.notifications where read_at is null
                               and (recipient_id is null or recipient_id = auth.uid())),
    'categories_total',      (select count(*) from public.event_categories),
    'templates_total',       (select count(*) from public.templates where is_active),
    'generated_at',          now()
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated, service_role;

-- Trigger functions do not need to be callable through the API.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.audit_row_change() from public, anon, authenticated;
revoke all on function public.notify_new_rsvp() from public, anon, authenticated;
