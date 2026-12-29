-- =============================================================================
-- M7/M8: private-invitation hardening, guest access RPC, moderated wishes,
-- link-preview rebuild log, data-retention (RA 10173) helpers.
--
--   * Anonymous REST can now read ONLY published, non-deleted, PUBLIC
--     invitations (and their children / media metadata). Private invitations
--     are served exclusively by get_invitation_for_guest_core(), which is
--     executable only by service_role, i.e. the submit-rsvp Edge Function
--     after rate limiting, and only for a valid guest code.
--   * wishes: guests submit through the Edge Function (rate limited); the
--     admin approves/hides; only approved wishes of public invitations are
--     readable anonymously.
--   * site_rebuild_requests: debounce + audit trail for the link-preview
--     rebuild (GitHub repository_dispatch) sent by the trigger-publish
--     Edge Function.
--   * app_settings + purge_guest_pii() + erase_guest_data(): retention and
--     erasure-on-request for guest personal data.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Private invitations are no longer readable by anon REST
-- ---------------------------------------------------------------------------
create or replace function public.is_invitation_public(p_invitation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.invitations i
    where i.id = p_invitation_id
      and i.status = 'published'
      and i.visibility = 'public'
      and i.deleted_at is null
  );
$$;

create or replace function public.is_media_public(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.media_usages mu
    join public.invitations i on i.id = mu.invitation_id
    where mu.media_id = p_media_id and i.status = 'published' and i.visibility = 'public'
      and i.deleted_at is null
  ) or exists (
    select 1 from public.program_items p
    join public.invitations i on i.id = p.invitation_id
    where p.image_media_id = p_media_id and i.status = 'published' and i.visibility = 'public'
      and i.deleted_at is null
  );
$$;

drop policy "invitations: public read published" on public.invitations;
create policy "invitations: public read published public" on public.invitations
  for select to anon, authenticated
  using (status = 'published' and visibility = 'public' and deleted_at is null);

-- ---------------------------------------------------------------------------
-- 2. Moderated wishes (guestbook)
-- ---------------------------------------------------------------------------
create type public.wish_status as enum ('pending', 'approved', 'hidden');

create table public.wishes (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations (id) on delete cascade,
  guest_id      uuid,
  name          text not null check (char_length(btrim(name)) between 1 and 80),
  message       text not null check (char_length(btrim(message)) between 1 and 500),
  status        public.wish_status not null default 'pending',
  ip_hash       text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  moderated_at  timestamptz,
  moderated_by  uuid references auth.users (id) on delete set null,
  foreign key (guest_id, invitation_id) references public.guests (id, invitation_id) on delete set null (guest_id)
);
create index wishes_invitation_idx on public.wishes (invitation_id, status, created_at desc);

alter table public.wishes enable row level security;
create policy "wishes: admin all" on public.wishes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "wishes: public read approved" on public.wishes
  for select to anon, authenticated
  using (status = 'approved' and public.is_invitation_public(invitation_id));

revoke all on public.wishes from anon, authenticated;
-- anon may read only the display columns (never guest_id / ip_hash)
grant select (id, invitation_id, name, message, status, created_at) on public.wishes to anon;
grant select, update, delete on public.wishes to authenticated;
grant all on public.wishes to service_role;

create or replace function public.wishes_moderation_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.moderated_at := now();
    new.moderated_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger wishes_moderation_stamp before update on public.wishes
  for each row execute function public.wishes_moderation_stamp();

create trigger wishes_audit
  after update or delete on public.wishes
  for each row execute function public.audit_row_change();

-- wish_submit_core: p = {slug, code?, name?, message, ip_hash?}
create or replace function public.wish_submit_core(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inv     public.invitations;
  v_guest   public.guests;
  v_code    text := upper(nullif(btrim(coalesce(p ->> 'code', '')), ''));
  v_name    text := public.rsvp_clean_text(p ->> 'name', 80);
  v_message text := public.rsvp_clean_text(p ->> 'message', 500);
  v_id      uuid;
  v_pending int;
begin
  select * into v_inv from public.invitations
   where slug = p ->> 'slug' and deleted_at is null and status = 'published'
   limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if not exists (
    select 1 from public.invitation_sections s
     where s.invitation_id = v_inv.id and s.type = 'wishes' and s.is_visible
       and coalesce((s.content ->> 'allowSubmissions')::boolean, true)
  ) then
    return jsonb_build_object('ok', false, 'error', 'DISABLED');
  end if;
  if v_code is not null then
    select * into v_guest from public.guests where invitation_id = v_inv.id and code = v_code;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
    end if;
  elsif v_inv.visibility = 'private' then
    return jsonb_build_object('ok', false, 'error', 'CODE_REQUIRED');
  end if;
  v_name := coalesce(v_name, v_guest.name);
  if v_name is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'name');
  end if;
  if v_message is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'message');
  end if;
  -- flood guard: at most 200 wishes waiting for moderation per invitation
  select count(*) into v_pending from public.wishes where invitation_id = v_inv.id and status = 'pending';
  if v_pending >= 200 then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  insert into public.wishes (invitation_id, guest_id, name, message, ip_hash)
  values (v_inv.id, v_guest.id, v_name, v_message, nullif(p ->> 'ip_hash', ''))
  returning id into v_id;

  insert into public.notifications (invitation_id, type, title, body, payload)
  values (v_inv.id, 'wish.new', format('New wish from %s', v_name),
          format('%s · waiting for your approval', v_inv.title),
          jsonb_build_object('wish_id', v_id));

  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending');
end;
$$;
revoke all on function public.wish_submit_core(jsonb) from public, anon, authenticated;
grant execute on function public.wish_submit_core(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Private invitation payload for a valid guest code (service_role only)
--    Shape matches the public REST select used by the SPA renderer.
-- ---------------------------------------------------------------------------
create or replace function public.get_invitation_for_guest_core(p_slug text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inv   public.invitations;
  v_guest public.guests;
  v_code  text := upper(nullif(btrim(coalesce(p_code, '')), ''));
begin
  select * into v_inv from public.invitations
   where slug = p_slug and deleted_at is null and status = 'published'
   limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if v_inv.visibility = 'private' then
    if v_code is null then
      return jsonb_build_object('ok', false, 'error', 'CODE_REQUIRED');
    end if;
    select * into v_guest from public.guests where invitation_id = v_inv.id and code = v_code;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'guest', case when v_guest.id is null then null else jsonb_build_object('name', v_guest.name) end,
    'invitation', jsonb_build_object(
      'id', v_inv.id, 'slug', v_inv.slug, 'title', v_inv.title,
      'category_id', v_inv.category_id, 'template_id', v_inv.template_id,
      'status', v_inv.status, 'visibility', v_inv.visibility,
      'published_at', v_inv.published_at, 'deleted_at', v_inv.deleted_at,
      'event_details', (select to_jsonb(e) from public.event_details e where e.invitation_id = v_inv.id),
      'theme_settings', (select to_jsonb(t) from public.theme_settings t where t.invitation_id = v_inv.id),
      'rsvp_settings', (select to_jsonb(r) from public.rsvp_settings r where r.invitation_id = v_inv.id),
      'invitation_sections', coalesce((
        select jsonb_agg(jsonb_build_object('id', s.id, 'type', s.type, 'title', s.title,
                 'sort_order', s.sort_order, 'is_visible', s.is_visible, 'content', s.content)
                 order by s.sort_order)
        from public.invitation_sections s where s.invitation_id = v_inv.id and s.is_visible), '[]'::jsonb),
      'program_items', coalesce((
        select jsonb_agg(jsonb_build_object('id', pi.id, 'time_label', pi.time_label, 'title', pi.title,
                 'description', pi.description, 'location', pi.location, 'image_url', pi.image_url,
                 'image_media_id', pi.image_media_id, 'sort_order', pi.sort_order) order by pi.sort_order)
        from public.program_items pi where pi.invitation_id = v_inv.id), '[]'::jsonb)
    ),
    'wishes', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'message', w.message,
               'created_at', w.created_at) order by w.created_at desc)
      from (select * from public.wishes w0
             where w0.invitation_id = v_inv.id and w0.status = 'approved'
             order by w0.created_at desc limit 100) w), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.get_invitation_for_guest_core(text, text) from public, anon, authenticated;
grant execute on function public.get_invitation_for_guest_core(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Link-preview rebuild requests (written by the trigger-publish function)
-- ---------------------------------------------------------------------------
create table public.site_rebuild_requests (
  id           bigint generated always as identity primary key,
  requested_at timestamptz not null default now(),
  requested_by uuid references auth.users (id) on delete set null,
  slug         text check (slug is null or char_length(slug) <= 100),
  reason       text check (reason is null or char_length(reason) <= 60),
  outcome      text not null check (outcome in ('dispatched', 'debounced', 'not_configured', 'failed')),
  detail       text check (detail is null or char_length(detail) <= 500)
);
create index site_rebuild_requests_time_idx on public.site_rebuild_requests (requested_at desc);
alter table public.site_rebuild_requests enable row level security;
create policy "site_rebuild_requests: admin read" on public.site_rebuild_requests
  for select to authenticated using (public.is_admin());
revoke all on public.site_rebuild_requests from anon, authenticated;
grant select on public.site_rebuild_requests to authenticated;
grant all on public.site_rebuild_requests to service_role;

-- ---------------------------------------------------------------------------
-- 5. Privacy: settings, retention purge, erasure on request
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,60}$'),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.app_settings enable row level security;
create policy "app_settings: admin all" on public.app_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.app_settings from anon, authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
insert into public.app_settings (key, value) values ('guest_data_retention_days', '90'::jsonb)
  on conflict (key) do nothing;

alter table public.invitations add column guest_data_purged_at timestamptz;

-- The activity log stays append-only, with ONE exception: the privacy
-- functions below may redact (never rewrite) entries - summary replaced and
-- diff cleared - inside their own transaction (transaction-local flag).
create or replace function public.audit_logs_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and current_setting('app.privacy_redaction', true) = 'on'
     and new.diff is null
     and (new.id, new.actor_id, new.action, new.entity, new.entity_id, new.invitation_id, new.created_at)
         is not distinct from (old.id, old.actor_id, old.action, old.entity, old.entity_id, old.invitation_id, old.created_at)
  then
    return new;
  end if;
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;

-- Anonymises guest personal data of events that ENDED more than p_days ago.
-- Keeps counts (attendance, attendee numbers) so reports stay meaningful.
-- p_dry_run = true only reports what would be purged.
create or replace function public.purge_guest_pii(p_days int, p_dry_run boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids       uuid[];
  v_guests    int;
  v_responses int;
  v_wishes    int;
  v_titles    jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can purge guest data' using errcode = '42501';
  end if;
  if p_days is null or p_days < 0 or p_days > 3650 then
    raise exception 'Retention days must be between 0 and 3650' using errcode = '22023';
  end if;

  select coalesce(array_agg(i.id), '{}') into v_ids
    from public.invitations i
    join public.event_details e on e.invitation_id = i.id
   where coalesce(e.end_at, e.start_at) is not null
     and coalesce(e.end_at, e.start_at) < now() - make_interval(days => p_days)
     and (exists (select 1 from public.guests g
                   where g.invitation_id = i.id
                     and (g.email is not null or g.phone is not null or g.name <> 'Removed guest'))
          or exists (select 1 from public.rsvp_responses r
                      where r.invitation_id = i.id and r.respondent_name <> 'Removed guest')
          or exists (select 1 from public.wishes w where w.invitation_id = i.id));

  select count(*) into v_guests from public.guests where invitation_id = any (v_ids);
  select count(*) into v_responses from public.rsvp_responses where invitation_id = any (v_ids);
  select count(*) into v_wishes from public.wishes where invitation_id = any (v_ids);
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'slug', i.slug)), '[]'::jsonb)
    into v_titles from public.invitations i where i.id = any (v_ids);

  if not p_dry_run and cardinality(v_ids) > 0 then
    perform set_config('app.privacy_redaction', 'on', true);
    update public.guests
       set name = 'Removed guest', email = null, phone = null, notes = null,
           table_name = null, seat_label = null, group_name = null
     where invitation_id = any (v_ids);
    update public.rsvp_responses
       set respondent_name = 'Removed guest', respondent_email = null, respondent_phone = null,
           companions = '[]'::jsonb, meal = null, dietary = null, requests = null, message = null,
           answers = '{}'::jsonb, ip_hash = null, device_hash = null
     where invitation_id = any (v_ids);
    delete from public.wishes where invitation_id = any (v_ids);
    -- the activity log copies names/emails into summaries and diffs
    update public.audit_logs
       set summary = format('%s record anonymised (retention purge)', initcap(entity)), diff = null
     where invitation_id = any (v_ids) and entity in ('guests', 'rsvp_responses', 'wishes');
    update public.notifications set title = 'Guest activity (anonymised)', body = null, payload = '{}'::jsonb
     where invitation_id = any (v_ids) and (type like 'rsvp.%' or type like 'wish.%');
    update public.invitations set guest_data_purged_at = now() where id = any (v_ids);
    perform set_config('app.privacy_redaction', 'off', true);
    insert into public.audit_logs (actor_id, action, entity, summary, diff)
    values (auth.uid(), 'purge', 'guests',
            format('Guest personal data purged for %s invitation(s) (events ended over %s days ago)',
                   cardinality(v_ids), p_days),
            jsonb_build_object('invitations', v_titles));
  end if;

  return jsonb_build_object('dry_run', p_dry_run, 'days', p_days, 'invitations', v_titles,
                            'guests', v_guests, 'responses', v_responses, 'wishes', v_wishes);
end;
$$;
revoke all on function public.purge_guest_pii(int, boolean) from public, anon;
grant execute on function public.purge_guest_pii(int, boolean) to authenticated;

-- Erasure on request: deletes ONE guest (with their RSVPs and wishes) or ONE
-- RSVP response permanently, and scrubs their names from the activity log.
create or replace function public.erase_guest_data(p_guest_id uuid default null, p_response_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_resp_ids uuid[];
  v_wish_ids uuid[] := '{}';
  v_guest    public.guests;
  v_n_resp   int;
  v_n_wish   int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can erase guest data' using errcode = '42501';
  end if;
  if (p_guest_id is null) = (p_response_id is null) then
    raise exception 'Pass exactly one of guest id or response id' using errcode = '22023';
  end if;

  if p_guest_id is not null then
    select * into v_guest from public.guests where id = p_guest_id;
    if not found then
      raise exception 'Guest not found' using errcode = 'P0002';
    end if;
    select coalesce(array_agg(id), '{}') into v_resp_ids from public.rsvp_responses where guest_id = p_guest_id;
    select coalesce(array_agg(id), '{}') into v_wish_ids from public.wishes where guest_id = p_guest_id;
    perform set_config('app.privacy_redaction', 'on', true);
    delete from public.wishes where guest_id = p_guest_id;
    get diagnostics v_n_wish = row_count;
  else
    v_resp_ids := array[p_response_id];
  end if;

  perform set_config('app.privacy_redaction', 'on', true);
  delete from public.rsvp_responses where id = any (v_resp_ids);
  get diagnostics v_n_resp = row_count;
  if p_guest_id is not null then
    delete from public.guests where id = p_guest_id;
  end if;

  update public.audit_logs
     set summary = format('%s record erased on request', initcap(entity)), diff = null
   where entity_id = any (v_resp_ids || v_wish_ids || coalesce(p_guest_id, '00000000-0000-0000-0000-000000000000'::uuid));
  update public.notifications set title = 'Guest activity (erased on request)', body = null, payload = '{}'::jsonb
   where (payload ->> 'rsvp_id')::uuid = any (v_resp_ids)
      or (payload ->> 'wish_id')::uuid = any (v_wish_ids)
      or (p_guest_id is not null and payload ->> 'guest_id' = p_guest_id::text);

  perform set_config('app.privacy_redaction', 'off', true);
  return jsonb_build_object('guest_deleted', p_guest_id is not null, 'responses_deleted', v_n_resp,
                            'wishes_deleted', v_n_wish);
end;
$$;
revoke all on function public.erase_guest_data(uuid, uuid) from public, anon;
grant execute on function public.erase_guest_data(uuid, uuid) to authenticated;
