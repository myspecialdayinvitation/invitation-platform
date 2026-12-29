-- =============================================================================
-- pgTAP: M5 media library + M6 guests & RSVP.
-- Everything runs inside a transaction that is ROLLED BACK.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(56);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-0000000000a5', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'm56-admin@local.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000b5', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'm56-viewer@local.test', '', now(), now(), now());
update profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a5';

-- ---------------------------------------------------------------------------
-- Media (as admin)
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true); end $$;
set local role authenticated;

insert into media_files (id, kind, storage_key, mime_type, size_bytes, width, height, variants, original_name)
values ('70000000-0000-4000-8000-000000000001', 'image', '70000000-0000-4000-8000-000000000001/main.webp',
        'image/webp', 1000, 2400, 1600,
        '{"thumb": {"key": "70000000-0000-4000-8000-000000000001/thumb.webp", "url": "https://x.test/old-thumb.webp"}}',
        'photo.jpg');

select lives_ok($$
  select public.save_invitation('41000000-0000-4000-8000-000000000001', '{
    "invitation": {"slug": "m56-media", "title": "Media test"},
    "event": {"time_zone": "Asia/Manila", "start_at": "2027-05-01T08:00:00Z"},
    "sections": [
      {"id": "51000000-0000-4000-8000-000000000001", "type": "hero", "is_visible": true,
       "content": {"image": "https://x.test/old.webp",
                   "imageMeta": {"mediaId": "70000000-0000-4000-8000-000000000001", "role": "hero",
                                 "crop": {"x": 10, "y": 5, "width": 50, "height": 80}, "focal": {"x": 35, "y": 45}, "aspect": "hero"}}},
      {"id": "51000000-0000-4000-8000-000000000002", "type": "gallery", "is_visible": true,
       "content": {"images": [{"url": "https://x.test/old.webp", "urlMeta": {"mediaId": "70000000-0000-4000-8000-000000000001", "role": "gallery"}},
                              {"url": "https://elsewhere.test/a.jpg"},
                              {"url": "https://x.test/b.jpg", "urlMeta": {"mediaId": "99999999-0000-4000-8000-000000000000", "role": "gallery"}}]}}
    ],
    "program": [{"id": "61000000-0000-4000-8000-000000000001", "title": "Dinner", "image_url": "https://x.test/old.webp",
                 "image_media_id": "70000000-0000-4000-8000-000000000001"}]
  }'::jsonb)
$$, 'save_invitation with media references');

select is((select count(*)::int from media_usages where invitation_id = '41000000-0000-4000-8000-000000000001'), 2,
  'media_usages synced from section content (unknown media ids ignored)');
select is((select role from media_usages where section_id = '51000000-0000-4000-8000-000000000001'), 'hero',
  'usage role comes from the meta');
select is((select crop -> 'area' ->> 'width' from media_usages where section_id = '51000000-0000-4000-8000-000000000001'),
  '50', 'crop area stored non-destructively in media_usages.crop');
select is((select focal_point ->> 'x' from media_usages where section_id = '51000000-0000-4000-8000-000000000001'),
  '35', 'focal point stored');
select is((select image_media_id from program_items where id = '61000000-0000-4000-8000-000000000001'),
  '70000000-0000-4000-8000-000000000001'::uuid, 'program item keeps its library image');
select is((select count(*)::int from media_where_used('70000000-0000-4000-8000-000000000001')), 3,
  'media_where_used lists hero, gallery and program usage');

select throws_ok($$delete from media_files where id = '70000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'media used by an active invitation cannot be deleted');

-- removing it from content removes the usage
select lives_ok($$
  select public.save_invitation('41000000-0000-4000-8000-000000000001', '{
    "invitation": {"slug": "m56-media", "title": "Media test"},
    "sections": [
      {"id": "51000000-0000-4000-8000-000000000001", "type": "hero", "is_visible": true,
       "content": {"image": "https://x.test/old.webp",
                   "imageMeta": {"mediaId": "70000000-0000-4000-8000-000000000001", "role": "hero"}}},
      {"id": "51000000-0000-4000-8000-000000000002", "type": "gallery", "is_visible": true, "content": {"images": []}}
    ]
  }'::jsonb)
$$, 'save without the gallery image');
select is((select count(*)::int from media_usages where invitation_id = '41000000-0000-4000-8000-000000000001'), 1,
  'usage removed when the image is removed from content');

-- duplicate copies usage links, never files
select lives_ok($$ select public.duplicate_invitation('41000000-0000-4000-8000-000000000001', 'm56-media-copy') $$,
  'duplicate invitation');
select is((select count(*)::int from media_usages where media_id = '70000000-0000-4000-8000-000000000001'), 2,
  'duplicate copied the usage link');
select is((select count(*)::int from media_files), 1, 'duplicate did not copy files');

-- replace keeps references
select lives_ok($$
  select public.media_replace_file('70000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001/r1-main.webp',
    'image/webp', 900, 1200, 800, null,
    '{"thumb": {"key": "70000000-0000-4000-8000-000000000001/r1-thumb.webp", "url": "https://x.test/new-thumb.webp"}}',
    'new.jpg', '{"https://x.test/old.webp": "https://x.test/new.webp"}')
$$, 'replace file');
select is((select content ->> 'image' from invitation_sections where id = '51000000-0000-4000-8000-000000000001'),
  'https://x.test/new.webp', 'replace rewrote the URL in section content');
select is((select image_url from program_items where id = '61000000-0000-4000-8000-000000000001'),
  'https://x.test/new.webp', 'replace rewrote the program image URL');
select is((select storage_key from media_files where id = '70000000-0000-4000-8000-000000000001'),
  '70000000-0000-4000-8000-000000000001/r1-main.webp', 'media row points to the new file');

-- trashed invitations do not block deletion
update invitations set deleted_at = now() where slug in ('m56-media', 'm56-media-copy');
select lives_ok($$delete from media_files where id = '70000000-0000-4000-8000-000000000001'$$,
  'media only used by trashed invitations can be deleted');
reset role;

-- ---------------------------------------------------------------------------
-- RSVP fixtures (as admin)
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true); end $$;
set local role authenticated;
select lives_ok($$
  select public.save_invitation('42000000-0000-4000-8000-000000000001', '{
    "invitation": {"slug": "m56-rsvp", "title": "RSVP test", "visibility": "public"},
    "event": {"time_zone": "Asia/Manila", "start_at": "2027-05-01T08:00:00Z"},
    "rsvp": {"enabled": true, "max_per_guest": 2, "allow_plus_one": false,
             "attendance_options": ["accept", "decline"], "collect_email": true, "collect_meal": true,
             "meal_options": ["Beef", "Fish"],
             "custom_questions": [{"id": "q1", "label": "Song", "type": "text", "required": true, "options": []}]}
  }'::jsonb)
$$, 'RSVP invitation saved');
update invitations set status = 'published' where id = '42000000-0000-4000-8000-000000000001';
insert into guests (id, invitation_id, name, code, allowed_seats, plus_one_allowed)
values ('43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', 'Lola Nena', 'TESTCODE2', 2, true);
select ok((select code from guests where name = 'Lola Nena') ~ '^[A-Z0-9]{4,16}$', 'guest saved with code');
select ok(public.generate_guest_code() ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$', 'generated codes avoid ambiguous characters');
reset role;

-- ---------------------------------------------------------------------------
-- Privilege boundaries
-- ---------------------------------------------------------------------------
set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
select throws_ok('select * from guests', '42501', null, 'anon cannot read guests');
select throws_ok('select * from rsvp_responses', '42501', null, 'anon cannot read rsvp_responses');
select throws_ok('select * from rsvp_rate_events', '42501', null, 'anon cannot read rate-limit events');
select throws_ok($$select rsvp_submit_core('{}'::jsonb)$$, '42501', null, 'anon cannot call rsvp_submit_core directly');
select throws_ok($$select rsvp_lookup_core('{}'::jsonb)$$, '42501', null, 'anon cannot call rsvp_lookup_core directly');
select throws_ok($$select submit_test_rsvp('42000000-0000-4000-8000-000000000001', '{}'::jsonb)$$, '42501', null,
  'anon cannot send test RSVPs');
select throws_ok($$select rsvp_stats(null)$$, '42501', null, 'anon cannot read RSVP stats');
select throws_ok($$insert into media_files (kind, storage_key) values ('image', 'x/y.webp')$$, '42501', null,
  'anon cannot create media rows');
reset role;

do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b5","role":"authenticated"}', true); end $$;
set local role authenticated;
select throws_ok($$select rsvp_submit_core('{}'::jsonb)$$, '42501', null, 'non-admin users cannot call rsvp_submit_core');
select throws_ok($$select submit_test_rsvp('42000000-0000-4000-8000-000000000001', '{}'::jsonb)$$, '42501', null,
  'non-admin users cannot send test RSVPs');
select is((select count(*)::int from guests), 0, 'non-admin sees no guests');
reset role;

-- ---------------------------------------------------------------------------
-- rsvp_submit_core (as service_role = the Edge Function)
-- ---------------------------------------------------------------------------
set local role service_role;
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "Ana", "email": "ana@example.com", "attendance": "accept",
  "attendee_count": 2, "meal": "Fish", "answers": {"q1": "Sway"}, "consent": true}'::jsonb) ->> 'ok', 'true',
  'public submission accepted');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "Ana B", "email": " ANA@example.com ", "attendance": "decline",
  "consent": true}'::jsonb) ->> 'updated', 'true', 'same email updates instead of duplicating');
select is((select count(*)::int from rsvp_responses where invitation_id = '42000000-0000-4000-8000-000000000001'), 1,
  'still one response for that email');
select is((select attendee_count from rsvp_responses where email_norm = 'ana@example.com'), 0, 'decline stores 0 attendees');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "Ben", "attendance": "accept", "attendee_count": 3,
  "answers": {"q1": "x"}, "consent": true}'::jsonb) ->> 'error', 'TOO_MANY', 'public link limited to max_per_guest');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "code": "TESTCODE2", "attendance": "accept", "attendee_count": 3,
  "answers": {"q1": "x"}, "consent": true}'::jsonb) ->> 'ok', 'true', 'guest code: allowed seats + plus-one = 3');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "code": "testcode2", "attendance": "accept", "attendee_count": 4,
  "answers": {"q1": "x"}, "consent": true}'::jsonb) ->> 'error', 'TOO_MANY', 'guest limit enforced');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "code": "TESTCODE2", "attendance": "accept", "attendee_count": 1,
  "answers": {"q1": "x"}, "consent": true}'::jsonb) ->> 'updated', 'true', 'same guest code updates the response');
select is((select count(*)::int from rsvp_responses where guest_id = '43000000-0000-4000-8000-000000000001'), 1,
  'one response per guest');
select is((select respondent_name from rsvp_responses where guest_id = '43000000-0000-4000-8000-000000000001'),
  'Lola Nena', 'name defaults to the guest name');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "code": "NOPE1234", "attendance": "accept", "consent": true}'::jsonb) ->> 'error',
  'INVALID_CODE', 'unknown code rejected');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "C", "attendance": "maybe", "consent": true}'::jsonb) ->> 'field',
  'attendance', 'attendance must be an allowed option');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "C", "attendance": "accept", "consent": true}'::jsonb) ->> 'field',
  'answers.q1', 'required custom question enforced');
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "C", "attendance": "decline", "consent": false}'::jsonb) ->> 'error',
  'CONSENT_REQUIRED', 'privacy consent required');
select is(rsvp_submit_core('{"slug": "nope-nope", "name": "C", "attendance": "decline", "consent": true}'::jsonb) ->> 'error',
  'NOT_FOUND', 'unknown slug');
select is((select count(*)::int from notifications where invitation_id = '42000000-0000-4000-8000-000000000001'), 4,
  'every accepted submission notified the admin (new + updates)');

update invitations set visibility = 'private' where id = '42000000-0000-4000-8000-000000000001';
select is(rsvp_submit_core('{"slug": "m56-rsvp", "name": "D", "attendance": "decline", "consent": true}'::jsonb) ->> 'error',
  'CODE_REQUIRED', 'private invitations require a guest code');
update rsvp_settings set deadline = now() - interval '1 minute' where invitation_id = '42000000-0000-4000-8000-000000000001';
select is(rsvp_submit_core('{"slug": "m56-rsvp", "code": "TESTCODE2", "attendance": "decline", "consent": true}'::jsonb) ->> 'error',
  'CLOSED', 'deadline closes the form');

select is(rsvp_rate_hit('t:bucket', 2, 60) and rsvp_rate_hit('t:bucket', 2, 60), true, 'rate limit allows up to the limit');
select is(rsvp_rate_hit('t:bucket', 2, 60), false, 'rate limit blocks after the limit');
reset role;

-- ---------------------------------------------------------------------------
-- Test RSVPs (admin) are excluded from stats and clearable
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true); end $$;
set local role authenticated;
select is(submit_test_rsvp('42000000-0000-4000-8000-000000000001',
  '{"name": "Tester", "code": "TESTCODE2", "attendance": "accept", "attendee_count": 1, "answers": {"q1": "x"}, "consent": true}'::jsonb) ->> 'ok',
  'true', 'test RSVP works even after the deadline / on private invitations (with code)');
select is((dashboard_stats() ->> 'rsvp_total')::int, 2, 'dashboard ignores test RSVPs');
select is((rsvp_stats('42000000-0000-4000-8000-000000000001') ->> 'responses_total')::int, 2, 'rsvp_stats ignores test RSVPs');
select is(clear_test_rsvps('42000000-0000-4000-8000-000000000001'), 1, 'clear_test_rsvps removes only test data');
reset role;

select * from finish();
rollback;
