-- =============================================================================
-- Database security & integrity tests (pgTAP). Run with: npm run test:db
-- Everything runs inside a transaction that is ROLLED BACK - no data persists.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(65);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres, bypassing RLS)
-- ---------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'admin-test@local.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'viewer-test@local.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'MySpecialDay.Invitation@gmail.com', '', now(), now(), now());

select is(
  (select role::text from profiles where id = '00000000-0000-4000-8000-0000000000c1'),
  'super_admin',
  'owner email is auto-promoted to super_admin');
select is(
  (select role::text from profiles where id = '00000000-0000-4000-8000-0000000000b1'),
  'viewer',
  'any other new user is a viewer (no admin access)');

update profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a1';

insert into invitations (id, slug, title, status, deleted_at) values
  ('10000000-0000-4000-8000-000000000001', 'test-published', 'Published Party', 'published', null),
  ('10000000-0000-4000-8000-000000000002', 'test-draft', 'Draft Party', 'draft', null),
  ('10000000-0000-4000-8000-000000000003', 'test-trashed', 'Trashed Party', 'published', now()),
  ('10000000-0000-4000-8000-000000000004', 'test-archived', 'Archived Party', 'archived', null);

insert into event_details (invitation_id, celebrant_name, start_at, time_zone, venue_name) values
  ('10000000-0000-4000-8000-000000000001', 'Ava', now() + interval '30 days', 'Asia/Manila', 'Garden Hall'),
  ('10000000-0000-4000-8000-000000000002', 'Ben', now() + interval '60 days', 'Asia/Manila', 'Secret Venue');
insert into theme_settings (invitation_id, font_pair_preset) values
  ('10000000-0000-4000-8000-000000000001', 'great-vibes-quicksand'),
  ('10000000-0000-4000-8000-000000000002', 'playfair-lato');
insert into rsvp_settings (invitation_id, max_per_guest) values
  ('10000000-0000-4000-8000-000000000001', 4),
  ('10000000-0000-4000-8000-000000000002', 2);
insert into invitation_sections (id, invitation_id, type, sort_order, is_visible) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'hero', 0, true),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'gallery', 1, true),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'faq', 2, false),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'hero', 0, true);

insert into media_files (id, kind, storage_key, mime_type, size_bytes) values
  ('30000000-0000-4000-8000-000000000001', 'image', 'test/in-use.webp', 'image/webp', 1000),
  ('30000000-0000-4000-8000-000000000002', 'image', 'test/trashed-only.webp', 'image/webp', 1000),
  ('30000000-0000-4000-8000-000000000003', 'image', 'test/unused.webp', 'image/webp', 1000),
  ('30000000-0000-4000-8000-000000000004', 'image', 'test/program.webp', 'image/webp', 1000),
  ('30000000-0000-4000-8000-000000000005', 'image', 'test/draft-only.webp', 'image/webp', 1000);
insert into media_usages (media_id, invitation_id, section_id, role, sort_order) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', null, 'hero', 0),
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 'gallery', 0),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', null, 'cover', 0),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', null, 'cover', 0);
insert into program_items (invitation_id, title, sort_order, image_media_id) values
  ('10000000-0000-4000-8000-000000000001', 'Welcome drinks', 0, '30000000-0000-4000-8000-000000000004'),
  ('10000000-0000-4000-8000-000000000001', 'Cake cutting', 1, null);

insert into guests (id, invitation_id, name, email, code, allowed_seats) values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Carla Cruz', 'carla@example.com', 'CARLA001', 2),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Dan Reyes', null, 'DANR0002', 1),
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Eve Santos', null, 'EVES0003', 1);
insert into rsvp_responses (invitation_id, guest_id, respondent_name, attendance, attendee_count, source) values
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Carla Cruz', 'accept', 2, 'guest');

insert into event_categories (id, slug, name, group_key, is_system) values
  ('50000000-0000-4000-8000-000000000001', 'test-custom-cat', 'Test Custom Category', 'other', false);

-- ---------------------------------------------------------------------------
-- ANON (public visitor)
-- ---------------------------------------------------------------------------
set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;

select results_eq(
  'select slug from invitations order by slug',
  $$values ('test-published'::text)$$,
  'anon sees ONLY published, non-deleted invitations');
select throws_ok('select * from guests', '42501', null, 'anon cannot read guests');
select throws_ok('select * from rsvp_responses', '42501', null, 'anon cannot read rsvp_responses');
select throws_ok('select * from notifications', '42501', null, 'anon cannot read notifications');
select throws_ok('select * from audit_logs', '42501', null, 'anon cannot read audit_logs');
select throws_ok('select * from profiles', '42501', null, 'anon cannot read profiles');
select is((select count(*)::int from event_details), 1, 'anon sees event_details of the published invitation only');
select is((select venue_name from event_details limit 1), 'Garden Hall', 'anon cannot see draft event details');
select results_eq(
  'select type from invitation_sections order by sort_order',
  $$values ('hero'::text), ('gallery'::text)$$,
  'anon sees only VISIBLE sections of published invitations');
select is((select count(*)::int from theme_settings), 1, 'anon sees theme of published invitation only');
select is((select count(*)::int from rsvp_settings), 1, 'anon sees rsvp_settings of published invitation only');
select is((select count(*)::int from program_items), 2, 'anon sees program of published invitation');
select results_eq(
  'select storage_key from media_files order by storage_key',
  $$values ('test/in-use.webp'::text), ('test/program.webp'::text)$$,
  'anon sees only media used by published invitations');
select throws_ok('select * from event_categories', '42501', null, 'anon cannot list categories');
select throws_ok(
  $$insert into invitations (slug, title) values ('hacker-invite', 'x')$$,
  '42501', null, 'anon cannot create invitations');
select throws_ok($$update invitations set title = 'pwned'$$, '42501', null, 'anon has no update privilege on invitations');
select throws_ok(
  $$select duplicate_invitation('10000000-0000-4000-8000-000000000001', 'anon-copy')$$,
  '42501', null, 'anon cannot call duplicate_invitation');
select throws_ok('select dashboard_stats()', '42501', null, 'anon cannot call dashboard_stats');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('media', 'anon-upload.jpg')$$,
  '42501', null, 'anon cannot upload to the media bucket');

reset role;
select is((select count(*)::int from invitations where title = 'pwned'), 0, 'anon cannot update invitations');

-- ---------------------------------------------------------------------------
-- VIEWER (authenticated but NOT admin)
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true); end $$;
set local role authenticated;

select is((select count(*)::int from guests), 0, 'non-admin user cannot read guests');
select is((select count(*)::int from rsvp_responses), 0, 'non-admin user cannot read rsvp_responses');
select is((select count(*)::int from invitations), 1, 'non-admin user sees only published invitations');
select is((select count(*)::int from profiles), 1, 'non-admin user sees only their own profile');
select throws_ok('select dashboard_stats()', '42501', null, 'non-admin cannot call dashboard_stats');
select throws_ok(
  $$select duplicate_invitation('10000000-0000-4000-8000-000000000001', 'viewer-copy')$$,
  '42501', null, 'non-admin cannot duplicate');
update profiles set role = 'admin' where id = auth.uid(); -- 0 rows under RLS
update guests set name = 'pwned';

reset role;
select is((select role::text from profiles where id = '00000000-0000-4000-8000-0000000000b1'), 'viewer',
  'non-admin cannot promote themselves');
select is((select count(*)::int from guests where name = 'pwned'), 0, 'non-admin cannot modify guests');

-- ---------------------------------------------------------------------------
-- ADMIN
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true); end $$;
set local role authenticated;

select is((select count(*)::int from guests), 3, 'admin reads all guests');
select is((select count(*)::int from invitations), 4, 'admin reads all invitations incl. drafts and trash');
select is(
  (select (dashboard_stats() ->> 'invitations_total')::int), 3,
  'dashboard_stats counts non-deleted invitations');
select is(
  (select (dashboard_stats() ->> 'attendees_confirmed')::int), 2,
  'dashboard_stats sums confirmed attendees');
select is(
  (select (dashboard_stats() ->> 'guests_pending')::int), 2,
  'dashboard_stats counts guests without a response');

-- duplicate_invitation
create temp table dup as
  select duplicate_invitation('10000000-0000-4000-8000-000000000001', 'test-published-copy') as id;

select is((select status::text from invitations where id = (select id from dup)), 'draft', 'duplicate is a draft');
select is((select count(*)::int from guests where invitation_id = (select id from dup)), 0,
  'duplicate does NOT copy guests');
select is((select count(*)::int from rsvp_responses where invitation_id = (select id from dup)), 0,
  'duplicate does NOT copy RSVP responses');
select is((select count(*)::int from invitation_sections where invitation_id = (select id from dup)), 3,
  'duplicate copies all sections');
select is((select count(*)::int from program_items where invitation_id = (select id from dup)), 2,
  'duplicate copies program items');
select is((select count(*)::int from media_usages where invitation_id = (select id from dup)), 2,
  'duplicate copies media usage links');
select is(
  (select count(*)::int from media_usages mu join invitation_sections s on s.id = mu.section_id
    where mu.invitation_id = (select id from dup) and s.invitation_id = (select id from dup)), 1,
  'section-scoped media usages point to the NEW sections');
select ok(
  exists (select 1 from event_details where invitation_id = (select id from dup) and venue_name = 'Garden Hall')
  and exists (select 1 from theme_settings where invitation_id = (select id from dup) and font_pair_preset = 'great-vibes-quicksand')
  and exists (select 1 from rsvp_settings where invitation_id = (select id from dup) and max_per_guest = 4),
  'duplicate copies event details, theme and RSVP settings');
select is((select count(*)::int from guests where invitation_id = '10000000-0000-4000-8000-000000000001'), 2,
  'source guests are untouched');
select throws_ok(
  $$select duplicate_invitation('10000000-0000-4000-8000-000000000001', 'test-draft')$$,
  '23505', null, 'duplicate with an existing slug fails (unique)');
select throws_ok(
  $$select duplicate_invitation('10000000-0000-4000-8000-000000000001', 'Bad Slug!')$$,
  '22023', null, 'duplicate with an invalid slug fails');

-- media protection
select throws_ok(
  $$delete from media_files where id = '30000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'media used by an active invitation cannot be deleted');
select throws_ok(
  $$delete from media_files where id = '30000000-0000-4000-8000-000000000004'$$,
  'P0001', null, 'media used by an active program item cannot be deleted');
select lives_ok(
  $$delete from media_files where id in ('30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003')$$,
  'unused media and media used only by trashed invitations can be deleted');

-- categories
select throws_ok(
  $$delete from event_categories where slug = 'wedding'$$,
  'P0001', null, 'system categories cannot be deleted');
select throws_ok(
  $$update event_categories set name = 'Renamed' where slug = 'wedding'$$,
  'P0001', null, 'system categories cannot be renamed');
select lives_ok(
  $$update event_categories set description = 'Edited description' where slug = 'wedding'$$,
  'system category descriptions/recommended sections can be edited');
select lives_ok(
  $$delete from event_categories where slug = 'test-custom-cat'$$,
  'custom categories can be deleted');

-- one active RSVP per guest
select throws_ok(
  $$insert into rsvp_responses (invitation_id, guest_id, respondent_name, attendance, attendee_count)
    values ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Carla again', 'decline', 0)$$,
  '23505', null, 'a guest cannot have two active RSVP responses');

select throws_ok(
  $$insert into rsvp_responses (invitation_id, guest_id, respondent_name, attendance, attendee_count)
    values ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'Eve', 'accept', 1)$$,
  '23503', null, 'an RSVP cannot reference a guest of another invitation');
select throws_ok(
  $$update event_details set time_zone = 'Mars/Olympus' where invitation_id = '10000000-0000-4000-8000-000000000001'$$,
  '22023', null, 'invalid IANA time zones are rejected');
insert into event_categories (id, slug, name, group_key) values
  ('50000000-0000-4000-8000-000000000002', 'test-used-cat', 'Used Category', 'other');
update invitations set category_id = '50000000-0000-4000-8000-000000000002'
  where id = '10000000-0000-4000-8000-000000000002';
select throws_ok(
  $$delete from event_categories where id = '50000000-0000-4000-8000-000000000002'$$,
  '23503', null, 'a category used by an invitation cannot be deleted');

reset role;

select ok(
  exists (select 1 from storage.buckets where id = 'media' and public),
  'media bucket exists and is public-read');
select ok(
  -- only rows written in THIS (rolled back) transaction, so leftovers from e2e runs do not matter
  (select count(*) from audit_logs where entity = 'invitations' and action = 'duplicate'
     and created_at = now()) = 1
  and (select count(*) from audit_logs where entity = 'guests' and action = 'create' and created_at = now()) >= 3,
  'audit triggers record invitation/guest changes');

-- Explicit Data API privileges (identical locally and in production)
select ok(not has_table_privilege('anon', 'public.event_categories', 'select'), 'anon cannot read categories');
select ok(not has_table_privilege('anon', 'public.invitations', 'insert'), 'anon cannot insert invitations');
select ok(not has_table_privilege('anon', 'public.invitations', 'truncate'), 'anon has no truncate privilege');
select ok(has_table_privilege('anon', 'public.invitations', 'select'), 'anon can select invitations (RLS limits to published)');
select ok(not has_table_privilege('authenticated', 'public.audit_logs', 'insert'), 'authenticated cannot write audit logs');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'delete'), 'authenticated cannot delete profiles');

select * from finish();
rollback;
