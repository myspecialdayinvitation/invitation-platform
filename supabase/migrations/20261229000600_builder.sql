-- =============================================================================
-- M3/M4: invitation builder.
--   * theme_settings.options (spacing, frame, opening screen, ornament ...)
--   * animation levels simplified to none / subtle / lively
--   * extra event fields (contact, motif) and program item image URLs
--   * section_snippets: reusable saved sections
--   * save_invitation(): atomic upsert of a whole invitation draft (autosave)
--   * duplicate_invitation(): re-created to copy the new columns
-- =============================================================================

-- ---------------------------------------------------------------------------
-- theme_settings
-- ---------------------------------------------------------------------------
alter table public.theme_settings
  add column options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object');

alter table public.theme_settings drop constraint theme_settings_animation_level_check;
update public.theme_settings set animation_level = 'lively' where animation_level in ('moderate', 'rich');
alter table public.theme_settings
  add constraint theme_settings_animation_level_check check (animation_level in ('none', 'subtle', 'lively'));

-- ---------------------------------------------------------------------------
-- event_details: contact + motif
-- ---------------------------------------------------------------------------
alter table public.event_details
  add column motif         text check (motif is null or char_length(motif) <= 200),
  add column contact_name  text check (contact_name is null or char_length(contact_name) <= 200),
  add column contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9+()\-\s.]{5,30}$'),
  add column contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- ---------------------------------------------------------------------------
-- program_items: image by URL until the media library (M5) is available
-- ---------------------------------------------------------------------------
alter table public.program_items
  add column image_url text check (image_url is null or image_url ~* '^https?://');

-- ---------------------------------------------------------------------------
-- section_snippets: reusable sections saved from the builder
-- ---------------------------------------------------------------------------
create table public.section_snippets (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  type       text not null check (type ~ '^[a-z][a-z0-9_]{1,40}$'),
  title      text check (title is null or char_length(title) <= 200),
  content    jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index section_snippets_type_idx on public.section_snippets (type, created_at desc);
create trigger section_snippets_set_updated_at before update on public.section_snippets
  for each row execute function public.set_updated_at();

alter table public.section_snippets enable row level security;
create policy "section_snippets: admin all" on public.section_snippets
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.section_snippets from anon, authenticated;
grant select, insert, update, delete on public.section_snippets to authenticated;
grant all on public.section_snippets to service_role;

-- ---------------------------------------------------------------------------
-- save_invitation(id, data): one call = one transaction. Used by the wizard
-- for create, explicit save and autosave. SECURITY INVOKER: RLS still applies.
--
-- data = {
--   invitation: {slug, title, category_id, template_id, visibility},
--   event: {...event_details columns}, theme: {...theme_settings columns},
--   rsvp: {...rsvp_settings columns},
--   sections: [{id, type, title, sort_order, is_visible, content}],
--   program:  [{id, starts_at, time_label, title, description, location, image_url, sort_order}]
-- }
-- Rows of OTHER invitations can never be touched: section/program upserts
-- only update rows whose invitation_id matches.
-- ---------------------------------------------------------------------------
create or replace function public.save_invitation(p_id uuid, p_data jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inv     jsonb := coalesce(p_data -> 'invitation', '{}'::jsonb);
  v_event   public.event_details;
  v_theme   public.theme_settings;
  v_rsvp    public.rsvp_settings;
  v_updated timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can save invitations' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'Invitation id is required' using errcode = '22023';
  end if;
  if exists (select 1 from public.invitations where id = p_id and deleted_at is not null) then
    raise exception 'This invitation is in the trash. Restore it before editing.' using errcode = 'P0001';
  end if;

  insert into public.invitations as i (id, slug, title, category_id, template_id, visibility, owner_id)
  values (
    p_id,
    v_inv ->> 'slug',
    v_inv ->> 'title',
    nullif(v_inv ->> 'category_id', '')::uuid,
    nullif(v_inv ->> 'template_id', '')::uuid,
    coalesce(nullif(v_inv ->> 'visibility', ''), 'public')::public.invitation_visibility,
    auth.uid()
  )
  on conflict (id) do update set
    slug        = excluded.slug,
    title       = excluded.title,
    category_id = excluded.category_id,
    template_id = excluded.template_id,
    visibility  = excluded.visibility,
    updated_at  = now()
  returning i.updated_at into v_updated;

  if p_data ? 'event' then
    v_event := jsonb_populate_record(null::public.event_details, p_data -> 'event');
    insert into public.event_details as d (
      invitation_id, event_label, celebrant_name, couple_name_1, couple_name_2, host_names, message,
      start_at, end_at, time_zone, venue_name, address, maps_url, latitude, longitude, dress_code,
      instructions, motif, contact_name, contact_phone, contact_email)
    values (
      p_id, v_event.event_label, v_event.celebrant_name, v_event.couple_name_1, v_event.couple_name_2,
      v_event.host_names, v_event.message, v_event.start_at, v_event.end_at,
      coalesce(v_event.time_zone, 'Asia/Manila'), v_event.venue_name, v_event.address, v_event.maps_url,
      v_event.latitude, v_event.longitude, v_event.dress_code, v_event.instructions, v_event.motif,
      v_event.contact_name, v_event.contact_phone, v_event.contact_email)
    on conflict (invitation_id) do update set
      event_label = excluded.event_label, celebrant_name = excluded.celebrant_name,
      couple_name_1 = excluded.couple_name_1, couple_name_2 = excluded.couple_name_2,
      host_names = excluded.host_names, message = excluded.message, start_at = excluded.start_at,
      end_at = excluded.end_at, time_zone = excluded.time_zone, venue_name = excluded.venue_name,
      address = excluded.address, maps_url = excluded.maps_url, latitude = excluded.latitude,
      longitude = excluded.longitude, dress_code = excluded.dress_code,
      instructions = excluded.instructions, motif = excluded.motif,
      contact_name = excluded.contact_name, contact_phone = excluded.contact_phone,
      contact_email = excluded.contact_email;
  end if;

  if p_data ? 'theme' then
    v_theme := jsonb_populate_record(null::public.theme_settings, p_data -> 'theme');
    insert into public.theme_settings as t (
      invitation_id, palette, font_pair_preset, advanced_typography, background, button_style,
      animation_level, decorations, options)
    values (
      p_id, coalesce(v_theme.palette, '{}'), coalesce(v_theme.font_pair_preset, 'playfair-lato'),
      v_theme.advanced_typography, coalesce(v_theme.background, '{}'), coalesce(v_theme.button_style, 'pill'),
      coalesce(v_theme.animation_level, 'subtle'), coalesce(v_theme.decorations, '[]'),
      coalesce(v_theme.options, '{}'))
    on conflict (invitation_id) do update set
      palette = excluded.palette, font_pair_preset = excluded.font_pair_preset,
      advanced_typography = excluded.advanced_typography, background = excluded.background,
      button_style = excluded.button_style, animation_level = excluded.animation_level,
      decorations = excluded.decorations, options = excluded.options;
  end if;

  if p_data ? 'rsvp' then
    v_rsvp := jsonb_populate_record(null::public.rsvp_settings, p_data -> 'rsvp');
    insert into public.rsvp_settings as r (
      invitation_id, enabled, deadline, max_per_guest, allow_plus_one, attendance_options,
      require_guest_code, custom_questions, meal_options, collect_email, collect_phone, collect_meal,
      collect_dietary, collect_requests, collect_message)
    values (
      p_id, coalesce(v_rsvp.enabled, true), v_rsvp.deadline, coalesce(v_rsvp.max_per_guest, 1),
      coalesce(v_rsvp.allow_plus_one, false), coalesce(v_rsvp.attendance_options, '{accept,decline}'),
      coalesce(v_rsvp.require_guest_code, false), coalesce(v_rsvp.custom_questions, '[]'),
      coalesce(v_rsvp.meal_options, '{}'), coalesce(v_rsvp.collect_email, false),
      coalesce(v_rsvp.collect_phone, false), coalesce(v_rsvp.collect_meal, false),
      coalesce(v_rsvp.collect_dietary, false), coalesce(v_rsvp.collect_requests, false),
      coalesce(v_rsvp.collect_message, true))
    on conflict (invitation_id) do update set
      enabled = excluded.enabled, deadline = excluded.deadline, max_per_guest = excluded.max_per_guest,
      allow_plus_one = excluded.allow_plus_one, attendance_options = excluded.attendance_options,
      require_guest_code = excluded.require_guest_code, custom_questions = excluded.custom_questions,
      meal_options = excluded.meal_options, collect_email = excluded.collect_email,
      collect_phone = excluded.collect_phone, collect_meal = excluded.collect_meal,
      collect_dietary = excluded.collect_dietary, collect_requests = excluded.collect_requests,
      collect_message = excluded.collect_message;
  end if;

  if p_data ? 'sections' then
    delete from public.invitation_sections s
    where s.invitation_id = p_id
      and s.id not in (
        select (x ->> 'id')::uuid from jsonb_array_elements(p_data -> 'sections') x where x ? 'id');

    insert into public.invitation_sections as s (id, invitation_id, type, title, sort_order, is_visible, content)
    select
      coalesce((x ->> 'id')::uuid, gen_random_uuid()), p_id, x ->> 'type', nullif(x ->> 'title', ''),
      coalesce((x ->> 'sort_order')::int, (ord - 1)::int), coalesce((x ->> 'is_visible')::boolean, true),
      coalesce(x -> 'content', '{}'::jsonb)
    from jsonb_array_elements(p_data -> 'sections') with ordinality as e(x, ord)
    on conflict (id) do update set
      type = excluded.type, title = excluded.title, sort_order = excluded.sort_order,
      is_visible = excluded.is_visible, content = excluded.content
    where s.invitation_id = p_id;
  end if;

  if p_data ? 'program' then
    delete from public.program_items p
    where p.invitation_id = p_id
      and p.id not in (
        select (x ->> 'id')::uuid from jsonb_array_elements(p_data -> 'program') x where x ? 'id');

    insert into public.program_items as p (
      id, invitation_id, starts_at, time_label, title, description, location, image_url, sort_order)
    select
      coalesce((x ->> 'id')::uuid, gen_random_uuid()), p_id, nullif(x ->> 'starts_at', '')::timestamptz,
      nullif(x ->> 'time_label', ''), x ->> 'title', nullif(x ->> 'description', ''),
      nullif(x ->> 'location', ''), nullif(x ->> 'image_url', ''),
      coalesce((x ->> 'sort_order')::int, (ord - 1)::int)
    from jsonb_array_elements(p_data -> 'program') with ordinality as e(x, ord)
    on conflict (id) do update set
      starts_at = excluded.starts_at, time_label = excluded.time_label, title = excluded.title,
      description = excluded.description, location = excluded.location,
      image_url = excluded.image_url, sort_order = excluded.sort_order
    where p.invitation_id = p_id;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.save_invitation(uuid, jsonb) from public, anon;
grant execute on function public.save_invitation(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- duplicate_invitation: same contract as before (never copies guests/RSVPs),
-- now including theme options, contact/motif fields and program image URLs.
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
  values (new_slug, left(v_src.title || ' (Copy)', 160), v_src.category_id, v_src.template_id, 'draft',
          v_src.visibility, auth.uid())
  returning id into v_new_id;

  insert into public.event_details (
    invitation_id, event_label, celebrant_name, couple_name_1, couple_name_2, host_names, message,
    start_at, end_at, time_zone, venue_name, address, maps_url, latitude, longitude, dress_code, instructions,
    motif, contact_name, contact_phone, contact_email)
  select v_new_id, event_label, celebrant_name, couple_name_1, couple_name_2, host_names, message,
    start_at, end_at, time_zone, venue_name, address, maps_url, latitude, longitude, dress_code, instructions,
    motif, contact_name, contact_phone, contact_email
  from public.event_details where invitation_id = src;

  insert into public.theme_settings (
    invitation_id, palette, font_pair_preset, advanced_typography, background, button_style, animation_level,
    decorations, options)
  select v_new_id, palette, font_pair_preset, advanced_typography, background, button_style, animation_level,
    decorations, options
  from public.theme_settings where invitation_id = src;

  insert into public.rsvp_settings (
    invitation_id, enabled, deadline, max_per_guest, allow_plus_one, attendance_options, require_guest_code,
    custom_questions, meal_options, collect_email, collect_phone, collect_meal, collect_dietary, collect_requests,
    collect_message)
  select v_new_id, enabled, deadline, max_per_guest, allow_plus_one, attendance_options, require_guest_code,
    custom_questions, meal_options, collect_email, collect_phone, collect_meal, collect_dietary, collect_requests,
    collect_message
  from public.rsvp_settings where invitation_id = src;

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

  insert into public.media_usages (media_id, invitation_id, section_id, role, sort_order, crop, focal_point, caption_override)
  select media_id, v_new_id, null, role, sort_order, crop, focal_point, caption_override
  from public.media_usages where invitation_id = src and section_id is null;

  insert into public.program_items (invitation_id, starts_at, time_label, title, description, location,
    image_media_id, image_url, sort_order)
  select v_new_id, starts_at, time_label, title, description, location, image_media_id, image_url, sort_order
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
