-- =============================================================================
-- M6: guests & RSVP.
--   * rsvp_responses: is_test (wizard "Test RSVP", excluded from stats),
--     device_hash (dedupe for public links), consent_at, normalised email /
--     phone (dedupe)
--   * guests: group, seat, party size checked in, readable default codes
--   * rsvp_settings: privacy notice (RA 10173), confirmation message,
--     guest confirmation email toggle
--   * rsvp_rate_events + rsvp_rate_hit(): sliding-window rate limiting
--   * rsvp_submit_core() / rsvp_lookup_core(): ALL business rules for guest
--     submissions (published, open, deadline, guest code, limits, answers,
--     consent, duplicate handling, admin notification). Executable ONLY by
--     service_role - i.e. the submit-rsvp Edge Function after it validated
--     the request, checked the honeypot/fill time and rate limits.
--   * submit_test_rsvp() / clear_test_rsvps(): admin-only wizard helpers
--   * rsvp_stats(): reports; dashboard_stats() now ignores test RSVPs
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.rsvp_responses
  add column is_test     boolean not null default false,
  add column device_hash text check (device_hash is null or device_hash ~ '^[0-9a-f]{64}$'),
  add column consent_at  timestamptz,
  add column email_norm  text generated always as (lower(btrim(respondent_email))) stored,
  add column phone_norm  text generated always as (nullif(regexp_replace(coalesce(respondent_phone, ''), '[^0-9]', '', 'g'), '')) stored;

alter table public.rsvp_responses
  add constraint rsvp_responses_phone_chk
    check (respondent_phone is null or respondent_phone ~ '^[0-9+()\-\s.]{5,30}$'),
  add constraint rsvp_responses_text_len_chk
    check (char_length(coalesce(meal, '')) <= 200 and char_length(coalesce(dietary, '')) <= 500);

-- One active REAL response per guest (test responses never block a guest).
drop index public.rsvp_responses_one_active_per_guest;
create unique index rsvp_responses_one_active_per_guest
  on public.rsvp_responses (guest_id) where guest_id is not null and deleted_at is null and not is_test;
create index rsvp_responses_dedupe_email_idx on public.rsvp_responses (invitation_id, email_norm)
  where deleted_at is null;
create index rsvp_responses_dedupe_phone_idx on public.rsvp_responses (invitation_id, phone_norm)
  where deleted_at is null;
create index rsvp_responses_dedupe_device_idx on public.rsvp_responses (invitation_id, device_hash)
  where deleted_at is null;

-- Readable, unambiguous guest codes (no 0/O, 1/I/L).
create or replace function public.generate_guest_code(p_length int default 8)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(p_length);
  v_out text := '';
begin
  for i in 0 .. p_length - 1 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
  end loop;
  return v_out;
end;
$$;
revoke all on function public.generate_guest_code(int) from public, anon;
grant execute on function public.generate_guest_code(int) to authenticated, service_role;

alter table public.guests
  alter column code set default public.generate_guest_code(8),
  add column group_name       text check (group_name is null or char_length(group_name) <= 120),
  add column seat_label       text check (seat_label is null or char_length(seat_label) <= 40),
  add column checked_in_count integer check (checked_in_count is null or checked_in_count between 0 and 60),
  add constraint guests_table_name_len_chk check (table_name is null or char_length(table_name) <= 80),
  add constraint guests_notes_len_chk check (notes is null or char_length(notes) <= 2000);

alter table public.rsvp_settings
  add column privacy_notice       text check (privacy_notice is null or char_length(privacy_notice) <= 2000),
  add column confirmation_message text check (confirmation_message is null or char_length(confirmation_message) <= 1000),
  add column email_guest_confirmation boolean not null default false;

-- Admin notifications are now written by rsvp_submit_core() (it knows whether
-- a submission is new, an update or a test).
drop trigger if exists rsvp_responses_notify on public.rsvp_responses;

-- ---------------------------------------------------------------------------
-- Rate limiting (sliding window)
-- ---------------------------------------------------------------------------
create table public.rsvp_rate_events (
  id         bigint generated always as identity primary key,
  bucket     text not null check (char_length(bucket) <= 200),
  created_at timestamptz not null default now()
);
create index rsvp_rate_events_bucket_idx on public.rsvp_rate_events (bucket, created_at);
alter table public.rsvp_rate_events enable row level security;
-- no policies: only service_role (bypasses RLS) can touch it
revoke all on public.rsvp_rate_events from anon, authenticated;
grant all on public.rsvp_rate_events to service_role;

create or replace function public.rsvp_rate_hit(p_bucket text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 42));
  delete from public.rsvp_rate_events
   where bucket = p_bucket and created_at < now() - make_interval(secs => p_window_seconds);
  select count(*) into v_count from public.rsvp_rate_events where bucket = p_bucket;
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.rsvp_rate_events (bucket) values (p_bucket);
  if random() < 0.02 then
    delete from public.rsvp_rate_events where created_at < now() - interval '1 day';
  end if;
  return true;
end;
$$;
revoke all on function public.rsvp_rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rsvp_rate_hit(text, int, int) to service_role;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.rsvp_clean_text(p text, p_max int)
returns text
language sql
immutable
set search_path = ''
as $$
  -- strip control characters (keep \n and \t), trim, cap length, '' -> null
  select nullif(btrim(left(regexp_replace(coalesce(p, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'), p_max)), '');
$$;
revoke all on function public.rsvp_clean_text(text, int) from public, anon;
grant execute on function public.rsvp_clean_text(text, int) to authenticated, service_role;

create or replace function public.rsvp_max_attendees(p_settings public.rsvp_settings, p_guest public.guests)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_guest.id is not null
      then p_guest.allowed_seats + case when p_guest.plus_one_allowed then 1 else 0 end
    else coalesce(p_settings.max_per_guest, 1) + case when coalesce(p_settings.allow_plus_one, false) then 1 else 0 end
  end;
$$;
revoke all on function public.rsvp_max_attendees(public.rsvp_settings, public.guests) from public, anon;
grant execute on function public.rsvp_max_attendees(public.rsvp_settings, public.guests) to authenticated, service_role;

-- (takes an id, not a row: a row-typed argument would make PostgREST expose
-- it as a computed column of rsvp_responses)
create or replace function public.rsvp_response_json(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'respondent_name', r.respondent_name, 'respondent_email', r.respondent_email,
    'respondent_phone', r.respondent_phone, 'attendance', r.attendance, 'attendee_count', r.attendee_count,
    'companions', r.companions, 'meal', r.meal, 'dietary', r.dietary, 'requests', r.requests,
    'message', r.message, 'answers', r.answers, 'submitted_at', r.submitted_at)
  from public.rsvp_responses r where r.id = p_id;
$$;
revoke all on function public.rsvp_response_json(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- rsvp_lookup_core: guest info for a private link (?g=CODE) or the device's
-- previous answer (public link). Never returns other guests.
-- p = {slug | invitation_id, code?, device_hash?, is_test?}
-- ---------------------------------------------------------------------------
create or replace function public.rsvp_lookup_core(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inv      public.invitations;
  v_settings public.rsvp_settings;
  v_guest    public.guests;
  v_resp     public.rsvp_responses;
  v_is_test  boolean := coalesce((p ->> 'is_test')::boolean, false);
  v_code     text := upper(nullif(btrim(coalesce(p ->> 'code', '')), ''));
  v_device   text := nullif(p ->> 'device_hash', '');
begin
  select * into v_inv from public.invitations
   where deleted_at is null
     and (id::text = p ->> 'invitation_id' or slug = p ->> 'slug')
     and (v_is_test or status = 'published')
   limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  select * into v_settings from public.rsvp_settings where invitation_id = v_inv.id;

  if v_code is not null then
    select * into v_guest from public.guests where invitation_id = v_inv.id and code = v_code;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
    end if;
    select * into v_resp from public.rsvp_responses
     where guest_id = v_guest.id and deleted_at is null and is_test = v_is_test
     order by submitted_at desc limit 1;
  elsif v_device is not null then
    select * into v_resp from public.rsvp_responses
     where invitation_id = v_inv.id and device_hash = v_device and guest_id is null
       and deleted_at is null and is_test = v_is_test
     order by submitted_at desc limit 1;
  end if;

  return jsonb_build_object(
    'ok', true,
    'guest', case when v_guest.id is null then null else jsonb_build_object(
      'name', v_guest.name,
      'allowed_seats', v_guest.allowed_seats,
      'plus_one_allowed', v_guest.plus_one_allowed,
      'max_attendees', public.rsvp_max_attendees(v_settings, v_guest)) end,
    'response', case when v_resp.id is null then null else public.rsvp_response_json(v_resp.id) end
  );
end;
$$;
revoke all on function public.rsvp_lookup_core(jsonb) from public, anon, authenticated;
grant execute on function public.rsvp_lookup_core(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- rsvp_submit_core
-- p = {slug | invitation_id, code?, device_hash?, ip_hash?, is_test?, name, email?, phone?,
--      attendance, attendee_count, companions[], meal?, dietary?, requests?, message?,
--      answers{}, consent}
-- Returns {ok:true, response_id, updated, ...} or {ok:false, error, field?}.
-- ---------------------------------------------------------------------------
create or replace function public.rsvp_submit_core(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inv        public.invitations;
  v_settings   public.rsvp_settings;
  v_guest      public.guests;
  v_existing   public.rsvp_responses;
  v_is_test    boolean := coalesce((p ->> 'is_test')::boolean, false);
  v_code       text := upper(nullif(btrim(coalesce(p ->> 'code', '')), ''));
  v_device     text := nullif(p ->> 'device_hash', '');
  v_name       text := public.rsvp_clean_text(p ->> 'name', 200);
  v_email      text := lower(public.rsvp_clean_text(p ->> 'email', 200));
  v_phone      text := public.rsvp_clean_text(p ->> 'phone', 30);
  v_attendance public.rsvp_attendance;
  v_count      int;
  v_max        int;
  v_companions jsonb := '[]'::jsonb;
  v_meal       text := public.rsvp_clean_text(p ->> 'meal', 200);
  v_dietary    text := public.rsvp_clean_text(p ->> 'dietary', 500);
  v_requests   text := public.rsvp_clean_text(p ->> 'requests', 2000);
  v_message    text := public.rsvp_clean_text(p ->> 'message', 2000);
  v_answers    jsonb := '{}'::jsonb;
  v_q          jsonb;
  v_a          text;
  v_c          text;
  v_key        text;
  v_id         uuid;
  v_updated    boolean := false;
begin
  -- invitation + settings ---------------------------------------------------
  select * into v_inv from public.invitations
   where deleted_at is null
     and (id::text = p ->> 'invitation_id' or slug = p ->> 'slug')
     and (v_is_test or status = 'published')
   limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  select * into v_settings from public.rsvp_settings where invitation_id = v_inv.id;
  if not found or not v_settings.enabled then
    return jsonb_build_object('ok', false, 'error', 'DISABLED');
  end if;
  if v_settings.deadline is not null and now() > v_settings.deadline and not v_is_test then
    return jsonb_build_object('ok', false, 'error', 'CLOSED');
  end if;

  -- guest code --------------------------------------------------------------
  if v_code is not null then
    select * into v_guest from public.guests where invitation_id = v_inv.id and code = v_code;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
    end if;
  elsif v_settings.require_guest_code or v_inv.visibility = 'private' then
    return jsonb_build_object('ok', false, 'error', 'CODE_REQUIRED');
  end if;

  -- respondent --------------------------------------------------------------
  v_name := coalesce(v_name, v_guest.name);
  if v_name is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'name');
  end if;
  if not v_settings.collect_email then v_email := null; end if;
  if not v_settings.collect_phone then v_phone := null; end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'email');
  end if;
  if v_phone is not null and v_phone !~ '^[0-9+()\-\s.]{5,30}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'phone');
  end if;

  -- attendance + party size ---------------------------------------------------
  begin
    v_attendance := (p ->> 'attendance')::public.rsvp_attendance;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'attendance');
  end;
  if v_attendance is null or not (v_attendance = any (v_settings.attendance_options)) then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'attendance');
  end if;

  v_max := public.rsvp_max_attendees(v_settings, v_guest);
  if v_attendance = 'decline' then
    v_count := 0;
  else
    begin
      v_count := coalesce((p ->> 'attendee_count')::int, 1);
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'attendee_count');
    end;
    if v_count < 1 then
      return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'attendee_count');
    end if;
    if v_count > v_max then
      return jsonb_build_object('ok', false, 'error', 'TOO_MANY', 'max', v_max);
    end if;
    if jsonb_typeof(p -> 'companions') = 'array' then
      for v_c in select jsonb_array_elements_text(p -> 'companions') loop
        v_c := public.rsvp_clean_text(v_c, 120);
        if v_c is not null and jsonb_array_length(v_companions) < v_count - 1 then
          v_companions := v_companions || to_jsonb(v_c);
        end if;
      end loop;
    end if;
  end if;

  -- optional fields -----------------------------------------------------------
  if not v_settings.collect_meal or v_attendance = 'decline' then
    v_meal := null;
  elsif v_meal is not null and cardinality(v_settings.meal_options) > 0
        and not (v_meal = any (v_settings.meal_options)) then
    return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'meal');
  end if;
  if not v_settings.collect_dietary then v_dietary := null; end if;
  if not v_settings.collect_requests then v_requests := null; end if;
  if not v_settings.collect_message then v_message := null; end if;

  -- custom questions ------------------------------------------------------------
  for v_q in select jsonb_array_elements(v_settings.custom_questions) loop
    v_a := public.rsvp_clean_text(p -> 'answers' ->> (v_q ->> 'id'), 500);
    if v_a is null then
      if coalesce((v_q ->> 'required')::boolean, false) and v_attendance <> 'decline' then
        return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'answers.' || (v_q ->> 'id'));
      end if;
      continue;
    end if;
    if v_q ->> 'type' = 'choice' and not ((v_q -> 'options') ? v_a) then
      return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'answers.' || (v_q ->> 'id'));
    end if;
    if v_q ->> 'type' = 'yes_no' and v_a not in ('yes', 'no') then
      return jsonb_build_object('ok', false, 'error', 'INVALID', 'field', 'answers.' || (v_q ->> 'id'));
    end if;
    v_answers := v_answers || jsonb_build_object(v_q ->> 'id', v_a);
  end loop;

  if coalesce((p ->> 'consent')::boolean, false) is not true then
    return jsonb_build_object('ok', false, 'error', 'CONSENT_REQUIRED');
  end if;

  -- duplicate handling --------------------------------------------------------
  -- guest code -> that guest's response; otherwise same email, same phone or
  -- same device within this invitation -> update instead of insert.
  v_key := coalesce(
    'g:' || v_guest.id::text,
    'e:' || v_email,
    case when length(regexp_replace(coalesce(v_phone, ''), '[^0-9]', '', 'g')) >= 7
         then 'p:' || regexp_replace(v_phone, '[^0-9]', '', 'g') end,
    'd:' || v_device,
    'n:' || gen_random_uuid()::text);
  perform pg_advisory_xact_lock(hashtextextended(v_inv.id::text || '|' || v_key || '|' || v_is_test::text, 7));

  if v_guest.id is not null then
    select * into v_existing from public.rsvp_responses
     where guest_id = v_guest.id and deleted_at is null and is_test = v_is_test limit 1;
  elsif left(v_key, 2) = 'e:' then
    select * into v_existing from public.rsvp_responses
     where invitation_id = v_inv.id and guest_id is null and email_norm = v_email
       and deleted_at is null and is_test = v_is_test order by submitted_at desc limit 1;
  elsif left(v_key, 2) = 'p:' then
    select * into v_existing from public.rsvp_responses
     where invitation_id = v_inv.id and guest_id is null and phone_norm = substr(v_key, 3)
       and deleted_at is null and is_test = v_is_test order by submitted_at desc limit 1;
  elsif left(v_key, 2) = 'd:' then
    select * into v_existing from public.rsvp_responses
     where invitation_id = v_inv.id and guest_id is null and device_hash = v_device
       and deleted_at is null and is_test = v_is_test order by submitted_at desc limit 1;
  end if;

  if v_existing.id is not null then
    update public.rsvp_responses set
      respondent_name = v_name, respondent_email = v_email, respondent_phone = v_phone,
      attendance = v_attendance, attendee_count = v_count, companions = v_companions,
      meal = v_meal, dietary = v_dietary, requests = v_requests, message = v_message,
      answers = v_answers, ip_hash = coalesce(nullif(p ->> 'ip_hash', ''), ip_hash),
      device_hash = coalesce(v_device, device_hash), source = 'guest', consent_at = now(),
      submitted_at = now()
    where id = v_existing.id;
    v_id := v_existing.id;
    v_updated := true;
  else
    insert into public.rsvp_responses (
      invitation_id, guest_id, respondent_name, respondent_email, respondent_phone, attendance,
      attendee_count, companions, meal, dietary, requests, message, answers, ip_hash, device_hash,
      source, is_test, consent_at)
    values (
      v_inv.id, v_guest.id, v_name, v_email, v_phone, v_attendance, v_count, v_companions, v_meal,
      v_dietary, v_requests, v_message, v_answers, nullif(p ->> 'ip_hash', ''), v_device, 'guest',
      v_is_test, now())
    returning id into v_id;
  end if;

  if not v_is_test then
    insert into public.notifications (invitation_id, type, title, body, payload)
    values (
      v_inv.id,
      case when v_updated then 'rsvp.updated' else 'rsvp.new' end,
      format('%s RSVP from %s', case when v_updated then 'Updated' else 'New' end, v_name),
      format('%s · %s · %s guest(s)', v_inv.title, initcap(v_attendance::text), v_count),
      jsonb_build_object('rsvp_id', v_id, 'attendance', v_attendance, 'attendee_count', v_count,
                         'guest_id', v_guest.id));
  end if;

  return jsonb_build_object(
    'ok', true,
    'response_id', v_id,
    'updated', v_updated,
    'invitation_title', v_inv.title,
    'respondent_name', v_name,
    'respondent_email', v_email,
    'attendance', v_attendance,
    'attendee_count', v_count,
    'email_guest_confirmation', v_settings.email_guest_confirmation,
    'admin_emails', (select coalesce(jsonb_agg(pr.email), '[]'::jsonb) from public.profiles pr
                     where pr.role in ('super_admin', 'admin') and pr.status = 'active'));
end;
$$;
revoke all on function public.rsvp_submit_core(jsonb) from public, anon, authenticated;
grant execute on function public.rsvp_submit_core(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Wizard "Test RSVP" (admin only): same rules, works on drafts, flagged
-- is_test, no notification, excluded from every statistic.
-- ---------------------------------------------------------------------------
create or replace function public.submit_test_rsvp(p_invitation_id uuid, p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators can send test RSVPs' using errcode = '42501';
  end if;
  return public.rsvp_submit_core(
    coalesce(p, '{}'::jsonb) - 'slug' - 'ip_hash'
      || jsonb_build_object('invitation_id', p_invitation_id, 'is_test', true)
  ) - 'admin_emails';
end;
$$;
revoke all on function public.submit_test_rsvp(uuid, jsonb) from public, anon;
grant execute on function public.submit_test_rsvp(uuid, jsonb) to authenticated, service_role;

create or replace function public.lookup_test_rsvp(p_invitation_id uuid, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators can do this' using errcode = '42501';
  end if;
  return public.rsvp_lookup_core(jsonb_build_object('invitation_id', p_invitation_id, 'code', p_code, 'is_test', true));
end;
$$;
revoke all on function public.lookup_test_rsvp(uuid, text) from public, anon;
grant execute on function public.lookup_test_rsvp(uuid, text) to authenticated, service_role;

create or replace function public.clear_test_rsvps(p_invitation_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare v_n integer;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can clear test RSVPs' using errcode = '42501';
  end if;
  delete from public.rsvp_responses where invitation_id = p_invitation_id and is_test;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.clear_test_rsvps(uuid) from public, anon;
grant execute on function public.clear_test_rsvps(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Reports: one invitation (p_invitation_id) or all live invitations (null).
-- ---------------------------------------------------------------------------
create or replace function public.rsvp_stats(p_invitation_id uuid default null)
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
    raise exception 'Only administrators can view RSVP reports' using errcode = '42501';
  end if;

  with inv as (
    select i.id, i.title from public.invitations i
    where i.deleted_at is null and (p_invitation_id is null or i.id = p_invitation_id)
  ),
  g as (select gu.* from public.guests gu join inv on inv.id = gu.invitation_id),
  r as (
    select rr.*, inv.title as invitation_title from public.rsvp_responses rr
    join inv on inv.id = rr.invitation_id
    where rr.deleted_at is null and not rr.is_test
  )
  select jsonb_build_object(
    'guests_total',        (select count(*) from g),
    'seats_invited',       (select coalesce(sum(allowed_seats + case when plus_one_allowed then 1 else 0 end), 0) from g),
    'guests_responded',    (select count(*) from g where exists (select 1 from r where r.guest_id = g.id)),
    'guests_pending',      (select count(*) from g where not exists (select 1 from r where r.guest_id = g.id)),
    'responses_total',     (select count(*) from r),
    'responses_public',    (select count(*) from r where guest_id is null),
    'accepted',            (select count(*) from r where attendance = 'accept'),
    'declined',            (select count(*) from r where attendance = 'decline'),
    'maybe',               (select count(*) from r where attendance = 'maybe'),
    'attendees_expected',  (select coalesce(sum(attendee_count), 0) from r where attendance = 'accept'),
    'attendees_maybe',     (select coalesce(sum(attendee_count), 0) from r where attendance = 'maybe'),
    'checked_in_guests',   (select count(*) from g where checked_in_at is not null),
    'checked_in_people',   (select coalesce(sum(coalesce(checked_in_count, allowed_seats)), 0) from g where checked_in_at is not null),
    'meals',               (select coalesce(jsonb_agg(jsonb_build_object('label', meal, 'count', n) order by n desc), '[]'::jsonb)
                              from (select meal, sum(attendee_count) as n from r
                                    where meal is not null and attendance <> 'decline' group by meal) m),
    'dietary',             (select coalesce(jsonb_agg(jsonb_build_object('label', dietary, 'count', n) order by n desc), '[]'::jsonb)
                              from (select dietary, count(*) as n from r
                                    where dietary is not null and attendance <> 'decline'
                                    group by dietary order by count(*) desc limit 50) d),
    'recent',              (select coalesce(jsonb_agg(x order by x ->> 'submitted_at' desc), '[]'::jsonb) from (
                              select jsonb_build_object('id', id, 'respondent_name', respondent_name,
                                'attendance', attendance, 'attendee_count', attendee_count,
                                'submitted_at', submitted_at, 'source', source,
                                'invitation_id', invitation_id, 'invitation_title', invitation_title) as x
                              from r order by submitted_at desc limit 10) rec),
    'generated_at',        now()
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.rsvp_stats(uuid) from public, anon;
grant execute on function public.rsvp_stats(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- dashboard_stats: same keys, test RSVPs excluded, plus response rate inputs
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
    where r.deleted_at is null and not r.is_test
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

-- ---------------------------------------------------------------------------
-- save_invitation / duplicate_invitation: persist + copy the new RSVP settings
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
      collect_dietary, collect_requests, collect_message, privacy_notice, confirmation_message,
      email_guest_confirmation)
    values (
      p_id, coalesce(v_rsvp.enabled, true), v_rsvp.deadline, coalesce(v_rsvp.max_per_guest, 1),
      coalesce(v_rsvp.allow_plus_one, false), coalesce(v_rsvp.attendance_options, '{accept,decline}'),
      coalesce(v_rsvp.require_guest_code, false), coalesce(v_rsvp.custom_questions, '[]'),
      coalesce(v_rsvp.meal_options, '{}'), coalesce(v_rsvp.collect_email, false),
      coalesce(v_rsvp.collect_phone, false), coalesce(v_rsvp.collect_meal, false),
      coalesce(v_rsvp.collect_dietary, false), coalesce(v_rsvp.collect_requests, false),
      coalesce(v_rsvp.collect_message, true), nullif(btrim(v_rsvp.privacy_notice), ''),
      nullif(btrim(v_rsvp.confirmation_message), ''), coalesce(v_rsvp.email_guest_confirmation, false))
    on conflict (invitation_id) do update set
      enabled = excluded.enabled, deadline = excluded.deadline, max_per_guest = excluded.max_per_guest,
      allow_plus_one = excluded.allow_plus_one, attendance_options = excluded.attendance_options,
      require_guest_code = excluded.require_guest_code, custom_questions = excluded.custom_questions,
      meal_options = excluded.meal_options, collect_email = excluded.collect_email,
      collect_phone = excluded.collect_phone, collect_meal = excluded.collect_meal,
      collect_dietary = excluded.collect_dietary, collect_requests = excluded.collect_requests,
      collect_message = excluded.collect_message, privacy_notice = excluded.privacy_notice,
      confirmation_message = excluded.confirmation_message,
      email_guest_confirmation = excluded.email_guest_confirmation;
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
    collect_message, privacy_notice, confirmation_message, email_guest_confirmation)
  select v_new_id, enabled, deadline, max_per_guest, allow_plus_one, attendance_options, require_guest_code,
    custom_questions, meal_options, collect_email, collect_phone, collect_meal, collect_dietary, collect_requests,
    collect_message, privacy_notice, confirmation_message, email_guest_confirmation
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
-- Realtime: the admin bell subscribes to new notifications (RLS still applies
-- to realtime, so only admins receive rows).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Defense in depth (re-stated): guests and responses are never readable by anon.
revoke all on public.guests, public.rsvp_responses, public.notifications from anon;
