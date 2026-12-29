-- =============================================================================
-- pgTAP: M7/M8 private-invitation hardening, guest access core, wishes,
-- link-preview rebuild log, retention purge and erasure.
-- Everything runs inside a transaction that is ROLLED BACK.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(45);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-0000000000a7', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'm78-admin@local.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000b7', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'm78-viewer@local.test', '', now(), now(), now());
update profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a7';

-- Fixtures (as postgres): one public + one private published invitation
insert into invitations (id, slug, title, status, visibility) values
  ('47000000-0000-4000-8000-000000000001', 'm78-public', 'Public party', 'published', 'public'),
  ('47000000-0000-4000-8000-000000000002', 'm78-private', 'Private party', 'published', 'private'),
  ('47000000-0000-4000-8000-000000000003', 'm78-past', 'Past party', 'published', 'public');
insert into event_details (invitation_id, celebrant_name, start_at, end_at, time_zone, venue_name) values
  ('47000000-0000-4000-8000-000000000001', 'Ava', now() + interval '30 days', null, 'Asia/Manila', 'Hall'),
  ('47000000-0000-4000-8000-000000000002', 'Secret Sam', now() + interval '30 days', null, 'Asia/Manila', 'Villa'),
  ('47000000-0000-4000-8000-000000000003', 'Old Olga', now() - interval '120 days', now() - interval '119 days', 'Asia/Manila', 'Barn');
insert into theme_settings (invitation_id) values
  ('47000000-0000-4000-8000-000000000001'), ('47000000-0000-4000-8000-000000000002'), ('47000000-0000-4000-8000-000000000003');
insert into rsvp_settings (invitation_id) values
  ('47000000-0000-4000-8000-000000000001'), ('47000000-0000-4000-8000-000000000002'), ('47000000-0000-4000-8000-000000000003');
insert into invitation_sections (invitation_id, type, sort_order, content, is_visible) values
  ('47000000-0000-4000-8000-000000000001', 'hero', 0, '{}', true),
  ('47000000-0000-4000-8000-000000000001', 'wishes', 1, '{}', true),
  ('47000000-0000-4000-8000-000000000002', 'hero', 0, '{}', true),
  ('47000000-0000-4000-8000-000000000002', 'wishes', 1, '{}', true),
  ('47000000-0000-4000-8000-000000000002', 'faq', 2, '{"items": []}', false),
  ('47000000-0000-4000-8000-000000000003', 'hero', 0, '{}', true);
insert into program_items (invitation_id, title, sort_order) values ('47000000-0000-4000-8000-000000000002', 'Dinner', 0);
insert into guests (id, invitation_id, name, email, phone, code, notes) values
  ('48000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000002', 'Pia Private', 'pia@x.test', '0917 000 0000', 'PRIV2345', 'VIP'),
  ('48000000-0000-4000-8000-000000000002', '47000000-0000-4000-8000-000000000003', 'Olga Guest', 'olga@x.test', null, 'PAST2345', null),
  ('48000000-0000-4000-8000-000000000003', '47000000-0000-4000-8000-000000000001', 'Erase Me', 'erase@x.test', null, 'ERAS2345', null);
insert into rsvp_responses (id, invitation_id, guest_id, respondent_name, respondent_email, attendance, attendee_count, message, ip_hash, source)
values
  ('49000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000003', '48000000-0000-4000-8000-000000000002',
   'Olga Guest', 'olga@x.test', 'accept', 2, 'See you!', repeat('a', 64), 'guest'),
  ('49000000-0000-4000-8000-000000000002', '47000000-0000-4000-8000-000000000003', null,
   'Walk In', null, 'decline', 0, null, null, 'guest'),
  ('49000000-0000-4000-8000-000000000003', '47000000-0000-4000-8000-000000000001', '48000000-0000-4000-8000-000000000003',
   'Erase Me', 'erase@x.test', 'accept', 1, null, null, 'guest');

-- ---------------------------------------------------------------------------
-- 1. anon REST: public visible, private NOT readable at all
-- ---------------------------------------------------------------------------
set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
select is((select count(*)::int from invitations where slug = 'm78-public'), 1, 'anon reads a published PUBLIC invitation');
select is((select count(*)::int from invitations where slug = 'm78-private'), 0, 'anon cannot read a published PRIVATE invitation');
select is((select count(*)::int from event_details where invitation_id = '47000000-0000-4000-8000-000000000002'), 0,
  'anon cannot read private event details (names, venue)');
select is((select count(*)::int from invitation_sections where invitation_id = '47000000-0000-4000-8000-000000000002'), 0,
  'anon cannot read private sections');
select is((select count(*)::int from program_items where invitation_id = '47000000-0000-4000-8000-000000000002'), 0,
  'anon cannot read private program');
select is((select count(*)::int from theme_settings where invitation_id = '47000000-0000-4000-8000-000000000002'), 0,
  'anon cannot read private theme');
select is((select count(*)::int from rsvp_settings where invitation_id = '47000000-0000-4000-8000-000000000002'), 0,
  'anon cannot read private RSVP settings');
select throws_ok($$ select public.get_invitation_for_guest_core('m78-private', 'PRIV2345') $$, '42501', null,
  'anon cannot call the guest-access core directly (Edge Function only)');
select throws_ok($$ select public.wish_submit_core('{}'::jsonb) $$, '42501', null, 'anon cannot call wish_submit_core directly');
select throws_ok($$ select * from site_rebuild_requests $$, '42501', null, 'anon cannot read the rebuild log');
select throws_ok($$ select * from app_settings $$, '42501', null, 'anon cannot read app settings');
select throws_ok($$ select public.purge_guest_pii(0, true) $$, '42501', null, 'anon cannot run the retention purge');
select throws_ok($$ select guest_id from wishes $$, '42501', null, 'anon cannot read wish guest ids / ip hashes (column grants)');
reset role;

-- ---------------------------------------------------------------------------
-- 2. guest access core (service_role path)
-- ---------------------------------------------------------------------------
select is(get_invitation_for_guest_core('m78-private', null) ->> 'error', 'CODE_REQUIRED', 'private without code -> CODE_REQUIRED');
select is(get_invitation_for_guest_core('m78-private', 'WRONG234') ->> 'error', 'INVALID_CODE', 'wrong code -> INVALID_CODE');
select is(get_invitation_for_guest_core('m78-private', 'PAST2345') ->> 'error', 'INVALID_CODE',
  'a code from ANOTHER invitation is rejected');
select is(get_invitation_for_guest_core('m78-private', 'priv2345') -> 'invitation' -> 'event_details' ->> 'celebrant_name',
  'Secret Sam', 'valid code (any case) returns the full payload');
select is(jsonb_array_length(get_invitation_for_guest_core('m78-private', 'PRIV2345') -> 'invitation' -> 'invitation_sections'), 2,
  'hidden sections are not returned');
select is(get_invitation_for_guest_core('m78-private', 'PRIV2345') -> 'guest' ->> 'name', 'Pia Private', 'guest name returned for greeting');
select ok((get_invitation_for_guest_core('m78-private', 'PRIV2345') -> 'guest') ? 'email' = false, 'guest email is never returned');
select is(get_invitation_for_guest_core('nope-nope', 'PRIV2345') ->> 'error', 'NOT_FOUND', 'unknown slug -> NOT_FOUND');
update invitations set status = 'draft' where id = '47000000-0000-4000-8000-000000000002';
select is(get_invitation_for_guest_core('m78-private', 'PRIV2345') ->> 'error', 'NOT_FOUND', 'unpublished private -> NOT_FOUND even with code');
update invitations set status = 'published' where id = '47000000-0000-4000-8000-000000000002';

-- ---------------------------------------------------------------------------
-- 3. wishes
-- ---------------------------------------------------------------------------
select is(wish_submit_core('{"slug":"m78-public","name":"Ana","message":"Congrats!"}') ->> 'status', 'pending', 'public wish stored as pending');
select is(wish_submit_core('{"slug":"m78-private","name":"X","message":"Hi"}') ->> 'error', 'CODE_REQUIRED', 'private wish needs a code');
select is(wish_submit_core('{"slug":"m78-private","code":"PRIV2345","message":"Love you"}') ->> 'status', 'pending',
  'private wish with code; name defaults to the guest');
select is((select name from wishes where message = 'Love you'), 'Pia Private', 'wish name from guest list');
select is(wish_submit_core('{"slug":"m78-past","name":"A","message":"B"}') ->> 'error', 'DISABLED', 'no wishes section -> DISABLED');
select is(wish_submit_core('{"slug":"m78-public","name":"A","message":"   "}') ->> 'error', 'INVALID', 'empty message rejected');
select is((select count(*)::int from notifications where type = 'wish.new' and invitation_id = '47000000-0000-4000-8000-000000000001'), 1,
  'admin notified about the new wish');

set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
select is((select count(*)::int from wishes where invitation_id = '47000000-0000-4000-8000-000000000001'), 0,
  'pending wishes are not public');
reset role;

do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a7","role":"authenticated"}', true); end $$;
set local role authenticated;
update wishes set status = 'approved' where invitation_id in ('47000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000002');
select is((select moderated_by from wishes where message = 'Congrats!'), '00000000-0000-4000-8000-0000000000a7'::uuid,
  'moderation stamps the admin');
reset role;

set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
select is((select count(*)::int from wishes where invitation_id = '47000000-0000-4000-8000-000000000001'), 1,
  'approved wish of a public invitation is readable');
select is((select count(*)::int from wishes where invitation_id = '47000000-0000-4000-8000-000000000002'), 0,
  'approved wish of a PRIVATE invitation is not readable anonymously');
reset role;
select is(jsonb_array_length(get_invitation_for_guest_core('m78-private', 'PRIV2345') -> 'wishes'), 1,
  'approved private wishes come with the guest payload');

-- ---------------------------------------------------------------------------
-- 4. non-admin authenticated user
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b7","role":"authenticated"}', true); end $$;
set local role authenticated;
select throws_ok($$ select public.purge_guest_pii(0, true) $$, '42501', null, 'non-admin cannot purge');
select throws_ok($$ select public.erase_guest_data('48000000-0000-4000-8000-000000000003', null) $$, '42501', null,
  'non-admin cannot erase');
select is((select count(*)::int from site_rebuild_requests), 0, 'non-admin sees no rebuild log rows');
reset role;

-- ---------------------------------------------------------------------------
-- 5. retention purge + erasure (admin)
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a7","role":"authenticated"}', true); end $$;
set local role authenticated;
select is((purge_guest_pii(90, true) -> 'invitations' -> 0 ->> 'slug'), 'm78-past', 'dry run lists only events ended > 90 days ago');
select is((select email from guests where id = '48000000-0000-4000-8000-000000000002'), 'olga@x.test', 'dry run changes nothing');
select is((purge_guest_pii(90, false) ->> 'responses')::int, 2, 'purge reports the anonymised responses');
select is((select name || coalesce(email, '-') from guests where id = '48000000-0000-4000-8000-000000000002'), 'Removed guest-',
  'guest name/email removed');
select is((select respondent_name || coalesce(message, '-') || coalesce(ip_hash, '-') || attendee_count
           from rsvp_responses where id = '49000000-0000-4000-8000-000000000001'), 'Removed guest--2',
  'response PII removed, attendee count kept');
select is((select email from guests where id = '48000000-0000-4000-8000-000000000001'), 'pia@x.test',
  'upcoming events are untouched');

select is((erase_guest_data('48000000-0000-4000-8000-000000000003', null) ->> 'responses_deleted')::int, 1,
  'erasure deletes the guest''s RSVPs');
select is((select count(*)::int from guests where id = '48000000-0000-4000-8000-000000000003'), 0, 'erasure deletes the guest');
reset role;

select * from finish();
rollback;
