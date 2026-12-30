-- =============================================================================
-- Private Client RSVP Link + PIN
--   * Allows the organizer to generate a secret, revocable, PIN-protected link
--     (/client/:token) per invitation so the client can view live RSVPs,
--     export CSV, log Messenger/phone RSVPs, and check guests in on event day
--     — without creating a user account or seeing any other event's data.
--   * Zero guest data is exposed via client_rsvp_meta() or anon REST.
--   * All unlock/action RPCs verify the bcrypt-hashed PIN via pgcrypto and are
--     rate-limited through public.rsvp_rate_hit().
-- =============================================================================

create table public.client_rsvp_shares (
  invitation_id     uuid primary key references public.invitations(id) on delete cascade,
  token             text not null unique check (token ~ '^[a-f0-9]{24,64}$'),
  pin_hash          text not null,
  allow_manual_rsvp boolean not null default true,
  allow_check_in    boolean not null default true,
  enabled           boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  last_accessed_at  timestamptz
);

create index client_rsvp_shares_token_idx on public.client_rsvp_shares (token) where enabled;

alter table public.client_rsvp_shares enable row level security;

revoke all on public.client_rsvp_shares from public, anon;
grant select, insert, update, delete on public.client_rsvp_shares to authenticated, service_role;

create policy "client_rsvp_shares: admin all"
  on public.client_rsvp_shares
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Internal payload builder (NEVER callable directly by anon or authenticated)
-- ---------------------------------------------------------------------------
create or replace function public._client_rsvp_payload(
  p_invitation_id  uuid,
  p_allow_manual   boolean,
  p_allow_check_in boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv jsonb;
  v_stats jsonb;
  v_responses jsonb;
  v_pending jsonb;
begin
  select jsonb_build_object(
    'id', i.id,
    'title', i.title,
    'slug', i.slug,
    'start_at', ed.start_at,
    'time_zone', coalesce(ed.time_zone, 'Asia/Manila'),
    'venue_name', ed.venue_name,
    'status', i.status
  )
    into v_inv
    from public.invitations i
    left join public.event_details ed on ed.invitation_id = i.id
   where i.id = p_invitation_id
     and i.deleted_at is null;

  select jsonb_build_object(
    'invited_guests', (
      select count(*)::int from public.guests g
       where g.invitation_id = p_invitation_id
    ),
    'confirmed_responses', (
      select count(*)::int from public.rsvp_responses r
       where r.invitation_id = p_invitation_id and r.deleted_at is null and not r.is_test
         and r.attendance = 'accept'
    ),
    'declined_responses', (
      select count(*)::int from public.rsvp_responses r
       where r.invitation_id = p_invitation_id and r.deleted_at is null and not r.is_test
         and r.attendance = 'decline'
    ),
    'maybe_responses', (
      select count(*)::int from public.rsvp_responses r
       where r.invitation_id = p_invitation_id and r.deleted_at is null and not r.is_test
         and r.attendance = 'maybe'
    ),
    'pending_guests', (
      select count(*)::int from public.guests g
       where g.invitation_id = p_invitation_id
         and not exists (
           select 1 from public.rsvp_responses r
            where r.guest_id = g.id and r.deleted_at is null and not r.is_test
         )
    ),
    'attending_headcount', (
      select coalesce(sum(r.attendee_count), 0)::int from public.rsvp_responses r
       where r.invitation_id = p_invitation_id and r.deleted_at is null and not r.is_test
         and r.attendance = 'accept'
    ),
    'checked_in_headcount', (
      select coalesce(sum(g.checked_in_count), 0)::int from public.guests g
       where g.invitation_id = p_invitation_id
         and g.checked_in_at is not null
    )
  ) into v_stats;

  select coalesce(jsonb_agg(row_obj order by submitted_at desc), '[]'::jsonb)
    into v_responses
    from (
      select r.submitted_at,
             jsonb_build_object(
               'id', r.id,
               'guest_id', r.guest_id,
               'respondent_name', r.respondent_name,
               'respondent_email', r.respondent_email,
               'respondent_phone', r.respondent_phone,
               'attendance', r.attendance::text,
               'attendee_count', r.attendee_count,
               'companions', r.companions,
               'meal', r.meal,
               'dietary', r.dietary,
               'special_requests', r.requests,
               'message', r.message,
               'source', r.source::text,
               'submitted_at', r.submitted_at,
               'table_name', g.table_name,
               'group_name', g.group_name,
               'checked_in_at', g.checked_in_at,
               'checked_in_count', g.checked_in_count
             ) as row_obj
        from public.rsvp_responses r
        left join public.guests g on g.id = r.guest_id
       where r.invitation_id = p_invitation_id
         and r.deleted_at is null
         and not r.is_test
    ) sub;

  select coalesce(jsonb_agg(row_obj order by lower(name), name), '[]'::jsonb)
    into v_pending
    from (
      select g.name,
             jsonb_build_object(
               'id', g.id,
               'name', g.name,
               'group_name', g.group_name,
               'table_name', g.table_name,
               'allowed_seats', g.allowed_seats,
               'checked_in_at', g.checked_in_at,
               'checked_in_count', g.checked_in_count
             ) as row_obj
        from public.guests g
       where g.invitation_id = p_invitation_id
         and not exists (
           select 1 from public.rsvp_responses r
            where r.guest_id = g.id and r.deleted_at is null and not r.is_test
         )
    ) sub;

  return jsonb_build_object(
    'invitation', v_inv,
    'permissions', jsonb_build_object(
      'allow_manual_rsvp', p_allow_manual,
      'allow_check_in', p_allow_check_in
    ),
    'stats', v_stats,
    'responses', v_responses,
    'pending_guests', v_pending
  );
end;
$$;

revoke all on function public._client_rsvp_payload(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public._client_rsvp_payload(uuid, boolean, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Admin RPCs
-- ---------------------------------------------------------------------------
create or replace function public.admin_upsert_client_rsvp_share(
  p_invitation_id    uuid,
  p_pin              text default null,
  p_allow_manual_rsvp boolean default true,
  p_allow_check_in   boolean default true,
  p_regenerate_token boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.client_rsvp_shares%rowtype;
  v_pin text := nullif(btrim(coalesce(p_pin, '')), '');
  v_token text;
  v_pin_hash text;
  v_row public.client_rsvp_shares%rowtype;
  v_email text;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.invitations i
     where i.id = p_invitation_id and i.deleted_at is null
  ) then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  select * into v_existing
    from public.client_rsvp_shares
   where invitation_id = p_invitation_id;

  if v_existing.invitation_id is null and v_pin is null then
    raise exception 'PIN_REQUIRED' using errcode = '22023';
  end if;

  if v_pin is not null and v_pin !~ '^[0-9]{4,8}$' then
    raise exception 'INVALID_PIN_FORMAT' using errcode = '22023';
  end if;

  if v_existing.invitation_id is null then
    v_token := encode(extensions.gen_random_bytes(18), 'hex');
    v_pin_hash := extensions.crypt(v_pin, extensions.gen_salt('bf', 8));
    insert into public.client_rsvp_shares (
      invitation_id, token, pin_hash, allow_manual_rsvp, allow_check_in, enabled, updated_at
    ) values (
      p_invitation_id, v_token, v_pin_hash, coalesce(p_allow_manual_rsvp, true), coalesce(p_allow_check_in, true), true, now()
    ) returning * into v_row;
  else
    v_token := case when p_regenerate_token then encode(extensions.gen_random_bytes(18), 'hex') else v_existing.token end;
    v_pin_hash := case when v_pin is not null then extensions.crypt(v_pin, extensions.gen_salt('bf', 8)) else v_existing.pin_hash end;
    update public.client_rsvp_shares
       set token = v_token,
           pin_hash = v_pin_hash,
           allow_manual_rsvp = coalesce(p_allow_manual_rsvp, v_existing.allow_manual_rsvp),
           allow_check_in = coalesce(p_allow_check_in, v_existing.allow_check_in),
           enabled = true,
           updated_at = now()
     where invitation_id = p_invitation_id
     returning * into v_row;
  end if;

  select email into v_email from public.profiles where id = auth.uid();
  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, invitation_id, summary, diff)
  values (
    auth.uid(),
    v_email,
    'client_rsvp_share_updated',
    'invitation',
    p_invitation_id,
    p_invitation_id,
    'Updated private client RSVP link',
    jsonb_build_object(
      'allow_manual_rsvp', v_row.allow_manual_rsvp,
      'allow_check_in', v_row.allow_check_in,
      'pin_changed', v_pin is not null,
      'token_rotated', coalesce(p_regenerate_token, false)
    )
  );

  return jsonb_build_object(
    'invitation_id', v_row.invitation_id,
    'token', v_row.token,
    'enabled', v_row.enabled,
    'allow_manual_rsvp', v_row.allow_manual_rsvp,
    'allow_check_in', v_row.allow_check_in,
    'updated_at', v_row.updated_at,
    'last_accessed_at', v_row.last_accessed_at
  );
end;
$$;

revoke all on function public.admin_upsert_client_rsvp_share(uuid, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_upsert_client_rsvp_share(uuid, text, boolean, boolean, boolean) to authenticated, service_role;

create or replace function public.admin_revoke_client_rsvp_share(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  delete from public.client_rsvp_shares where invitation_id = p_invitation_id;

  select email into v_email from public.profiles where id = auth.uid();
  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, invitation_id, summary)
  values (
    auth.uid(),
    v_email,
    'client_rsvp_share_revoked',
    'invitation',
    p_invitation_id,
    p_invitation_id,
    'Revoked private client RSVP link'
  );
end;
$$;

revoke all on function public.admin_revoke_client_rsvp_share(uuid) from public, anon;
grant execute on function public.admin_revoke_client_rsvp_share(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Public Client RPCs (strictly scoped by secret token + bcrypt PIN)
-- ---------------------------------------------------------------------------
create or replace function public.client_rsvp_meta(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  select jsonb_build_object(
    'title', i.title,
    'start_at', ed.start_at,
    'time_zone', coalesce(ed.time_zone, 'Asia/Manila'),
    'venue_name', ed.venue_name,
    'allow_manual_rsvp', s.allow_manual_rsvp,
    'allow_check_in', s.allow_check_in
  )
    into v_out
    from public.client_rsvp_shares s
    join public.invitations i on i.id = s.invitation_id and i.deleted_at is null
    left join public.event_details ed on ed.invitation_id = i.id
   where s.token = btrim(coalesce(p_token, ''))
     and s.enabled = true;

  return v_out;
end;
$$;

revoke all on function public.client_rsvp_meta(text) from public;
grant execute on function public.client_rsvp_meta(text) to anon, authenticated, service_role;

create or replace function public.client_rsvp_unlock(p_token text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(coalesce(p_token, ''));
  v_share public.client_rsvp_shares%rowtype;
begin
  if not public.rsvp_rate_hit('client_pin:' || left(v_token, 36), 10, 900) then
    raise exception 'TOO_MANY_ATTEMPTS' using errcode = 'P0001';
  end if;

  select s.* into v_share
    from public.client_rsvp_shares s
    join public.invitations i on i.id = s.invitation_id and i.deleted_at is null
   where s.token = v_token
     and s.enabled = true;

  if v_share.invitation_id is null or extensions.crypt(btrim(coalesce(p_pin, '')), v_share.pin_hash) <> v_share.pin_hash then
    raise exception 'INVALID_PIN' using errcode = 'P0001';
  end if;

  update public.client_rsvp_shares
     set last_accessed_at = now()
   where invitation_id = v_share.invitation_id;

  return public._client_rsvp_payload(
    v_share.invitation_id,
    v_share.allow_manual_rsvp,
    v_share.allow_check_in
  );
end;
$$;

revoke all on function public.client_rsvp_unlock(text, text) from public;
grant execute on function public.client_rsvp_unlock(text, text) to anon, authenticated, service_role;

create or replace function public.client_rsvp_record_manual(
  p_token          text,
  p_pin            text,
  p_name           text,
  p_attendance     text,
  p_attendee_count int default 1,
  p_message        text default null,
  p_dietary        text default null,
  p_phone          text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(coalesce(p_token, ''));
  v_share public.client_rsvp_shares%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
  v_att text := lower(btrim(coalesce(p_attendance, '')));
  v_count int;
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_dietary text := nullif(left(btrim(coalesce(p_dietary, '')), 500), '');
  v_msg text := nullif(left(btrim(coalesce(p_message, '')), 2000), '');
begin
  if not public.rsvp_rate_hit('client_act:' || left(v_token, 36), 30, 900) then
    raise exception 'TOO_MANY_ATTEMPTS' using errcode = 'P0001';
  end if;

  select s.* into v_share
    from public.client_rsvp_shares s
    join public.invitations i on i.id = s.invitation_id and i.deleted_at is null
   where s.token = v_token
     and s.enabled = true;

  if v_share.invitation_id is null or extensions.crypt(btrim(coalesce(p_pin, '')), v_share.pin_hash) <> v_share.pin_hash then
    raise exception 'INVALID_PIN' using errcode = 'P0001';
  end if;

  if not v_share.allow_manual_rsvp then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;

  if v_att not in ('accept', 'decline', 'maybe') then
    raise exception 'INVALID_ATTENDANCE' using errcode = '22023';
  end if;

  if v_phone is not null and v_phone !~ '^[0-9+()\-\s.]{5,30}$' then
    v_phone := null;
  end if;

  v_count := case
    when v_att = 'decline' then 0
    else greatest(1, least(coalesce(p_attendee_count, 1), 50))
  end;

  insert into public.rsvp_responses (
    invitation_id,
    respondent_name,
    respondent_phone,
    attendance,
    attendee_count,
    dietary,
    message,
    source,
    is_test,
    consent_at
  ) values (
    v_share.invitation_id,
    v_name,
    v_phone,
    v_att::public.rsvp_attendance,
    v_count,
    v_dietary,
    v_msg,
    'manual'::public.rsvp_source,
    false,
    now()
  );

  return public._client_rsvp_payload(
    v_share.invitation_id,
    v_share.allow_manual_rsvp,
    v_share.allow_check_in
  );
end;
$$;

revoke all on function public.client_rsvp_record_manual(text, text, text, text, int, text, text, text) from public;
grant execute on function public.client_rsvp_record_manual(text, text, text, text, int, text, text, text) to anon, authenticated, service_role;

create or replace function public.client_rsvp_check_in(
  p_token      text,
  p_pin        text,
  p_guest_id   uuid,
  p_checked_in boolean,
  p_count      int default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(coalesce(p_token, ''));
  v_share public.client_rsvp_shares%rowtype;
begin
  if not public.rsvp_rate_hit('client_act:' || left(v_token, 36), 60, 900) then
    raise exception 'TOO_MANY_ATTEMPTS' using errcode = 'P0001';
  end if;

  select s.* into v_share
    from public.client_rsvp_shares s
    join public.invitations i on i.id = s.invitation_id and i.deleted_at is null
   where s.token = v_token
     and s.enabled = true;

  if v_share.invitation_id is null or extensions.crypt(btrim(coalesce(p_pin, '')), v_share.pin_hash) <> v_share.pin_hash then
    raise exception 'INVALID_PIN' using errcode = 'P0001';
  end if;

  if not v_share.allow_check_in then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  update public.guests
     set checked_in_at = case when coalesce(p_checked_in, false) then coalesce(checked_in_at, now()) else null end,
         checked_in_count = case
           when coalesce(p_checked_in, false) then greatest(0, least(coalesce(p_count, allowed_seats, 1), 60))
           else null
         end
   where id = p_guest_id
     and invitation_id = v_share.invitation_id;

  return public._client_rsvp_payload(
    v_share.invitation_id,
    v_share.allow_manual_rsvp,
    v_share.allow_check_in
  );
end;
$$;

revoke all on function public.client_rsvp_check_in(text, text, uuid, boolean, int) from public;
grant execute on function public.client_rsvp_check_in(text, text, uuid, boolean, int) to anon, authenticated, service_role;
