-- =============================================================================
-- M5: media library.
--   * media_files: original file name + 'logo' usage role
--   * media_usages kept in sync automatically from section content: any object
--     inside invitation_sections.content that carries a "mediaId" (written by
--     the wizard's MediaPicker) becomes a usage row (role, order, crop, focal).
--     This makes "where used" and delete protection exact, and
--     duplicate_invitation() copies usage links simply by copying sections.
--   * save_invitation(): program items can reference a library image
--   * media_where_used(): usage list for the details drawer / delete dialog
--   * storage: objects referenced as a media file's main key OR one of its
--     variants (thumb, poster) cannot be deleted
-- =============================================================================

alter table public.media_files
  add column original_name text check (original_name is null or char_length(original_name) <= 255);

alter table public.media_usages drop constraint media_usages_role_check;
alter table public.media_usages
  add constraint media_usages_role_check check (
    role in ('cover', 'hero', 'gallery', 'video', 'music', 'background', 'og_image', 'program', 'profile',
             'logo', 'other'));

-- ---------------------------------------------------------------------------
-- Section content -> media_usages
-- ---------------------------------------------------------------------------
create or replace function public.refresh_section_media(p_section_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sec public.invitation_sections;
begin
  delete from public.media_usages where section_id = p_section_id;
  select * into v_sec from public.invitation_sections where id = p_section_id;
  if not found then
    return;
  end if;

  insert into public.media_usages (media_id, invitation_id, section_id, role, sort_order, crop, focal_point)
  select
    mf.id,
    v_sec.invitation_id,
    v_sec.id,
    case
      when m.obj ->> 'role' in ('cover', 'hero', 'gallery', 'video', 'music', 'background', 'og_image', 'program',
                                'profile', 'logo', 'other')
        then m.obj ->> 'role'
      else 'other'
    end,
    (m.ord - 1)::int,
    case when jsonb_typeof(m.obj -> 'crop') = 'object'
      then jsonb_build_object('area', m.obj -> 'crop', 'aspect', m.obj -> 'aspect') end,
    case when jsonb_typeof(m.obj -> 'focal') = 'object' then m.obj -> 'focal' end
  from jsonb_path_query(v_sec.content, 'strict $.** ? (@.mediaId.type() == "string")')
         with ordinality as m(obj, ord)
  join public.media_files mf on mf.id::text = m.obj ->> 'mediaId';
end;
$$;

create or replace function public.invitation_sections_sync_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_section_media(new.id);
  return null;
end;
$$;

create trigger invitation_sections_sync_media
  after insert or update of content on public.invitation_sections
  for each row execute function public.invitation_sections_sync_media();

revoke all on function public.refresh_section_media(uuid) from public, anon, authenticated;
revoke all on function public.invitation_sections_sync_media() from public, anon, authenticated;

-- Backfill (sections saved before this migration)
do $$
declare r record;
begin
  for r in select id from public.invitation_sections loop
    perform public.refresh_section_media(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Where used (RLS applies: admins only see rows)
-- ---------------------------------------------------------------------------
create or replace function public.media_where_used(p_media_id uuid)
returns table (
  invitation_id uuid,
  title         text,
  slug          text,
  status        public.invitation_status,
  deleted       boolean,
  role          text,
  section_type  text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select i.id, i.title, i.slug, i.status, i.deleted_at is not null, mu.role, s.type
  from public.media_usages mu
  join public.invitations i on i.id = mu.invitation_id
  left join public.invitation_sections s on s.id = mu.section_id
  where mu.media_id = p_media_id
  union all
  select i.id, i.title, i.slug, i.status, i.deleted_at is not null, 'program', 'program'
  from public.program_items p
  join public.invitations i on i.id = p.invitation_id
  where p.image_media_id = p_media_id;
$$;

revoke all on function public.media_where_used(uuid) from public, anon;
grant execute on function public.media_where_used(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- media_replace_file: swap the stored file of a media item while keeping all
-- references. Invitation content stores public URLs, so every old URL
-- (main / thumb / poster) is rewritten to the new one in sections that use
-- this media and in program items - all in one transaction.
-- p_url_map = {"<old url>": "<new url>", ...}
-- ---------------------------------------------------------------------------
create or replace function public.media_replace_file(
  p_media_id      uuid,
  p_storage_key   text,
  p_mime_type     text,
  p_size_bytes    bigint,
  p_width         integer,
  p_height        integer,
  p_duration      numeric,
  p_variants      jsonb,
  p_original_name text,
  p_url_map       jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_kind    public.media_kind;
  v_pair    record;
  v_touched integer := 0;
  v_n       integer;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can replace media' using errcode = '42501';
  end if;
  select kind into v_kind from public.media_files where id = p_media_id for update;
  if not found then
    raise exception 'Media file not found' using errcode = 'P0002';
  end if;
  if v_kind = 'embed' then
    raise exception 'Embedded videos cannot be replaced with a file' using errcode = '22023';
  end if;

  update public.media_files set
    storage_key = p_storage_key, mime_type = p_mime_type, size_bytes = p_size_bytes, width = p_width,
    height = p_height, duration_seconds = p_duration, variants = coalesce(p_variants, '{}'::jsonb),
    original_name = coalesce(p_original_name, original_name)
  where id = p_media_id;

  for v_pair in select key as old_url, value as new_url from jsonb_each_text(coalesce(p_url_map, '{}'::jsonb))
  loop
    continue when v_pair.old_url is null or v_pair.old_url = '' or v_pair.new_url is null;
    update public.invitation_sections s
       set content = replace(s.content::text, to_json(v_pair.old_url)::text, to_json(v_pair.new_url)::text)::jsonb
     where s.id in (select mu.section_id from public.media_usages mu where mu.media_id = p_media_id)
       and position(v_pair.old_url in s.content::text) > 0;
    get diagnostics v_n = row_count;
    v_touched := v_touched + v_n;
    update public.program_items set image_url = v_pair.new_url
     where image_media_id = p_media_id and image_url = v_pair.old_url;
  end loop;
  return v_touched;
end;
$$;

revoke all on function public.media_replace_file(uuid, text, text, bigint, integer, integer, numeric, jsonb, text, jsonb)
  from public, anon;
grant execute on function public.media_replace_file(uuid, text, text, bigint, integer, integer, numeric, jsonb, text, jsonb)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- save_invitation: program items may reference a library image
-- (identical to the M4 version otherwise)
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
      id, invitation_id, starts_at, time_label, title, description, location, image_url, image_media_id,
      sort_order)
    select
      coalesce((x ->> 'id')::uuid, gen_random_uuid()), p_id, nullif(x ->> 'starts_at', '')::timestamptz,
      nullif(x ->> 'time_label', ''), x ->> 'title', nullif(x ->> 'description', ''),
      nullif(x ->> 'location', ''), nullif(x ->> 'image_url', ''),
      (select mf.id from public.media_files mf where mf.id::text = nullif(x ->> 'image_media_id', '')),
      coalesce((x ->> 'sort_order')::int, (ord - 1)::int)
    from jsonb_array_elements(p_data -> 'program') with ordinality as e(x, ord)
    on conflict (id) do update set
      starts_at = excluded.starts_at, time_label = excluded.time_label, title = excluded.title,
      description = excluded.description, location = excluded.location,
      image_url = excluded.image_url, image_media_id = excluded.image_media_id,
      sort_order = excluded.sort_order
    where p.invitation_id = p_id;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.save_invitation(uuid, jsonb) from public, anon;
grant execute on function public.save_invitation(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- duplicate_invitation: copies usage links (never files). Sections are
-- copied one by one so each copy gets exactly the source section's usages.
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

  -- sections: the sync trigger derives usages from the copied content; then the
  -- source's usage rows are copied exactly (keeps crop/focal and any usage
  -- not expressed in content)
  for v_sec in
    select * from public.invitation_sections where invitation_id = src order by sort_order, created_at
  loop
    insert into public.invitation_sections (invitation_id, type, title, sort_order, is_visible, content)
    values (v_new_id, v_sec.type, v_sec.title, v_sec.sort_order, v_sec.is_visible, v_sec.content)
    returning id into v_new_sec;
    delete from public.media_usages where section_id = v_new_sec;
    insert into public.media_usages (media_id, invitation_id, section_id, role, sort_order, crop, focal_point, caption_override)
    select media_id, v_new_id, v_new_sec, role, sort_order, crop, focal_point, caption_override
    from public.media_usages where invitation_id = src and section_id = v_sec.id;
  end loop;

  -- invitation-level usages (not tied to a section)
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

-- ---------------------------------------------------------------------------
-- Media audit (uploads / replacements / deletions show in the activity log)
-- ---------------------------------------------------------------------------
create or replace function public.audit_media_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   public.media_files := coalesce(new, old);
  v_label text := coalesce(v_row.original_name, v_row.embed_url, v_row.storage_key, 'file');
  v_action text;
begin
  if tg_op = 'INSERT' then v_action := 'create';
  elsif tg_op = 'DELETE' then v_action := 'delete';
  elsif old.storage_key is distinct from new.storage_key then v_action := 'replace';
  else return null; -- caption / alt edits are not worth an audit row
  end if;
  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, summary)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), v_action, 'media_files', v_row.id,
          format('Media "%s" %s', v_label,
                 case v_action when 'create' then 'added' when 'delete' then 'deleted' else 'replaced' end));
  return null;
end;
$$;
create trigger media_files_audit
  after insert or update or delete on public.media_files
  for each row execute function public.audit_media_change();
revoke all on function public.audit_media_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: protect variants (thumbnails / posters) of existing media too
-- ---------------------------------------------------------------------------
drop policy if exists "media bucket: admin delete unreferenced" on storage.objects;
create policy "media bucket: admin delete unreferenced" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and public.is_admin()
    and not exists (
      select 1 from public.media_files mf
      where mf.storage_bucket = storage.objects.bucket_id
        and (mf.storage_key = storage.objects.name
             or mf.variants -> 'thumb' ->> 'key' = storage.objects.name
             or mf.variants -> 'poster' ->> 'key' = storage.objects.name)
    )
  );
