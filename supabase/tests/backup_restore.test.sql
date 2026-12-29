-- =============================================================================
-- pgTAP: M8 backup & recovery (restore_backup).
-- Everything runs inside a transaction that is ROLLED BACK.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(42);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-0000000000a8', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'm8-admin@local.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000b8', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'm8-viewer@local.test', '', now(), now(), now());
update profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a8';

-- ---------------------------------------------------------------------------
-- Fixture: invitation with details, theme, RSVP settings, sections using a
-- library image, program, guests and RSVPs (incl. generated columns)
-- ---------------------------------------------------------------------------
insert into media_files (id, kind, storage_key, mime_type, size_bytes, width, height, original_name, uploader_id)
values ('b8000000-0000-4000-8000-0000000000f1', 'image', 'b8000000-0000-4000-8000-0000000000f1/main.webp',
        'image/webp', 1000, 1200, 800, 'm8.jpg', '00000000-0000-4000-8000-0000000000a8');
insert into invitations (id, slug, title, status, owner_id, category_id)
values ('b8000000-0000-4000-8000-000000000001', 'm8-party', 'M8 Party', 'published',
        '00000000-0000-4000-8000-0000000000a8', (select id from event_categories order by sort_order limit 1));
insert into event_details (invitation_id, celebrant_name, start_at, time_zone, venue_name)
values ('b8000000-0000-4000-8000-000000000001', 'Ava', '2027-05-01T08:00:00Z', 'Asia/Manila', 'Garden');
insert into theme_settings (invitation_id) values ('b8000000-0000-4000-8000-000000000001');
insert into rsvp_settings (invitation_id, max_per_guest) values ('b8000000-0000-4000-8000-000000000001', 3);
insert into invitation_sections (id, invitation_id, type, sort_order, content)
values
  ('b8000000-0000-4000-8000-000000000011', 'b8000000-0000-4000-8000-000000000001', 'hero', 0,
   '{"image": "https://x.test/a.webp", "imageMeta": {"mediaId": "b8000000-0000-4000-8000-0000000000f1", "role": "hero"}}'),
  ('b8000000-0000-4000-8000-000000000012', 'b8000000-0000-4000-8000-000000000001', 'footer', 1, '{}');
-- make the usage differ from what the trigger would derive (backup must win)
update media_usages set focal_point = '{"x": 10, "y": 20}' where section_id = 'b8000000-0000-4000-8000-000000000011';
insert into program_items (id, invitation_id, title, image_media_id, sort_order)
values ('b8000000-0000-4000-8000-000000000021', 'b8000000-0000-4000-8000-000000000001', 'Dinner',
        'b8000000-0000-4000-8000-0000000000f1', 0);
insert into guests (id, invitation_id, name, code, allowed_seats, checked_in_at)
values
  ('b8000000-0000-4000-8000-000000000031', 'b8000000-0000-4000-8000-000000000001', 'Lola Nena', 'M8CODE01', 2, now()),
  ('b8000000-0000-4000-8000-000000000032', 'b8000000-0000-4000-8000-000000000001', 'Tito Boy', 'M8CODE02', 1, null);
insert into rsvp_responses (id, invitation_id, guest_id, respondent_name, respondent_email, respondent_phone,
                            attendance, attendee_count, source)
values
  ('b8000000-0000-4000-8000-000000000041', 'b8000000-0000-4000-8000-000000000001',
   'b8000000-0000-4000-8000-000000000031', 'Lola Nena', 'Lola@Example.com', '+63 917 000 0000', 'accept', 2, 'guest'),
  ('b8000000-0000-4000-8000-000000000042', 'b8000000-0000-4000-8000-000000000001',
   null, 'Walk In', null, null, 'decline', 0, 'manual');

-- snapshot = what the backup page exports (to_jsonb of every row)
create temp table bk (name text primary key, data jsonb);
create function pg_temp.bk_rows(p_sql text) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]'') from (%s) t', p_sql) into v;
  return v;
end $$;
create function pg_temp.bk_snapshot() returns jsonb language sql as $$
  select jsonb_build_object(
    'invitations',         pg_temp.bk_rows($q$select * from public.invitations where id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'event_details',       pg_temp.bk_rows($q$select * from public.event_details where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'theme_settings',      pg_temp.bk_rows($q$select * from public.theme_settings where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'rsvp_settings',       pg_temp.bk_rows($q$select * from public.rsvp_settings where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'invitation_sections', pg_temp.bk_rows($q$select * from public.invitation_sections where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'program_items',       pg_temp.bk_rows($q$select * from public.program_items where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'media_usages',        pg_temp.bk_rows($q$select * from public.media_usages where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'guests',              pg_temp.bk_rows($q$select * from public.guests where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'rsvp_responses',      pg_temp.bk_rows($q$select * from public.rsvp_responses where invitation_id = 'b8000000-0000-4000-8000-000000000001'$q$),
    'media_files',         pg_temp.bk_rows($q$select * from public.media_files where id = 'b8000000-0000-4000-8000-0000000000f1'$q$)
  )
$$;
insert into bk values ('before', pg_temp.bk_snapshot());
insert into bk values ('backup', jsonb_build_object(
  'format', 'invitation-platform-backup', 'version', 1, 'created_at', now(),
  'tables', (select data from bk where name = 'before')
    || jsonb_build_object('profiles', '[{"id": "00000000-0000-4000-8000-0000000000a8"}]'::jsonb,
                          'audit_logs', '[]'::jsonb)));
grant all on bk to authenticated;
grant execute on function pg_temp.bk_rows(text), pg_temp.bk_snapshot() to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.restore_backup(jsonb, text, boolean)', 'execute'),
  'anon cannot execute restore_backup');
select ok(has_function_privilege('authenticated', 'public.restore_backup(jsonb, text, boolean)', 'execute'),
  'authenticated can execute restore_backup (admin check inside)');
select ok(not has_function_privilege('authenticated', 'public.restore_backup_table(text, jsonb, text)', 'execute'),
  'internal helper is not callable through the API');

do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b8","role":"authenticated"}', true); end $$;
set local role authenticated;
select throws_ok($$ select restore_backup((select data from bk where name = 'backup'), 'skip') $$,
  '42501', null, 'non-admin users cannot restore');
reset role;

-- ---------------------------------------------------------------------------
-- As admin
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a8","role":"authenticated"}', true); end $$;
set local role authenticated;

select throws_ok($$ select restore_backup((select data from bk where name = 'backup'), 'merge') $$,
  '22023', null, 'unknown strategy rejected');
select throws_ok($$ select restore_backup('{"format": "something-else", "version": 1, "tables": {}}', 'skip') $$,
  '22023', null, 'foreign file format rejected');
select throws_ok($$ select restore_backup('{"format": "invitation-platform-backup", "version": 99, "tables": {}}', 'skip') $$,
  '22023', null, 'unknown backup version rejected');

-- skip with everything present: nothing changes
select is(restore_backup((select data from bk where name = 'backup'), 'skip') -> 'tables' -> 'guests',
  '{"rows": 2, "inserted": 0, "updated": 0, "skipped": 2, "matched": 0, "conflicts": 0}'::jsonb,
  'skip: existing guests are skipped');
select is(pg_temp.bk_snapshot(), (select data from bk where name = 'before'), 'skip on existing data changes nothing');
select ok(restore_backup((select data from bk where name = 'backup'), 'skip') -> 'ignored_tables' ? 'profiles',
  'profiles are never restored (reported as ignored)');

-- ---------------------------------------------------------------------------
-- Round trip: permanently delete, dry run, restore, compare
-- ---------------------------------------------------------------------------
delete from invitations where id = 'b8000000-0000-4000-8000-000000000001';
select is((select count(*)::int from guests where invitation_id = 'b8000000-0000-4000-8000-000000000001'), 0,
  'invitation and its guests are gone');

select is((restore_backup((select data from bk where name = 'backup'), 'skip', true) -> 'tables' -> 'guests' ->> 'inserted')::int,
  2, 'dry run reports the guests that would be restored');
select is((select count(*)::int from invitations where id = 'b8000000-0000-4000-8000-000000000001'), 0,
  'dry run changed nothing');
select is((select count(*)::int from audit_logs where action = 'restore_backup' and created_at = now()), 2,
  'dry run left no audit entry (only the two earlier restores)');

insert into bk values ('result', restore_backup((select data from bk where name = 'backup'), 'skip'));
select is((select (data ->> 'conflict_count')::int from bk where name = 'result'), 0, 'restore without conflicts');
select is((select (data -> 'tables' -> 'rsvp_responses' ->> 'inserted')::int from bk where name = 'result'), 2,
  'RSVPs restored');
select is(pg_temp.bk_snapshot() -> 'invitations', (select data -> 'invitations' from bk where name = 'before'),
  'invitation row identical');
select is(pg_temp.bk_snapshot() -> 'guests', (select data -> 'guests' from bk where name = 'before'),
  'guest rows identical (codes, check-in)');
select is(pg_temp.bk_snapshot() -> 'rsvp_responses', (select data -> 'rsvp_responses' from bk where name = 'before'),
  'RSVP rows identical (generated email_norm / phone_norm recomputed)');
select is(pg_temp.bk_snapshot() -> 'media_usages', (select data -> 'media_usages' from bk where name = 'before'),
  'media usages identical (backup wins over the sync trigger)');
select is(pg_temp.bk_snapshot(), (select data from bk where name = 'before'), 'every restored row is identical');
select is((select count(*)::int from audit_logs where action = 'restore_backup' and created_at = now()), 3, 'restore is audited');

-- ---------------------------------------------------------------------------
-- Overwrite
-- ---------------------------------------------------------------------------
update guests set name = 'Changed' where id = 'b8000000-0000-4000-8000-000000000031';
select is((restore_backup((select data from bk where name = 'backup'), 'skip') -> 'tables' -> 'guests' ->> 'skipped')::int,
  2, 'skip keeps the changed guest');
select is((select name from guests where id = 'b8000000-0000-4000-8000-000000000031'), 'Changed', 'skip did not overwrite');
select is((restore_backup((select data from bk where name = 'backup'), 'overwrite') -> 'tables' -> 'guests' ->> 'updated')::int,
  2, 'overwrite replaces existing guests');
select is((select name from guests where id = 'b8000000-0000-4000-8000-000000000031'), 'Lola Nena',
  'overwrite restored the backed-up value');

-- ---------------------------------------------------------------------------
-- Unique conflicts are skipped and reported, not fatal
-- ---------------------------------------------------------------------------
insert into bk values ('conflict', jsonb_build_object('format', 'invitation-platform-backup', 'version', 1, 'tables',
  jsonb_build_object(
    'invitations', jsonb_build_array(
      jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000c1', 'slug', 'm8-party', 'title', 'Same slug'),
      jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000c2', 'slug', 'm8-other', 'title', 'Other',
                         'owner_id', '99999999-9999-4999-8999-999999999999')),
    'guests', jsonb_build_array(
      jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000c3', 'invitation_id', 'b8000000-0000-4000-8000-0000000000c2',
                         'name', 'Dup code', 'code', 'M8CODE01'),
      jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000c4', 'invitation_id', 'b8000000-0000-4000-8000-0000000000c2',
                         'name', 'Fine', 'code', 'M8CODE09'),
      jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000c5', 'invitation_id', 'b8000000-0000-4000-8000-0000000000c1',
                         'name', 'Orphan', 'code', 'M8CODE08')))));
insert into bk values ('conflict_result', restore_backup((select data from bk where name = 'conflict'), 'skip'));
select is((select (data ->> 'conflict_count')::int from bk where name = 'conflict_result'), 3,
  'slug clash, guest-code clash and orphan guest reported');
select is((select string_agg(c ->> 'kind', ',' order by c ->> 'kind') from bk, jsonb_array_elements(data -> 'conflicts') c
           where name = 'conflict_result'), 'duplicate,duplicate,missing_parent', 'conflict kinds');
select is((select count(*)::int from guests where id = 'b8000000-0000-4000-8000-0000000000c4'), 1,
  'non-conflicting rows were still restored');
select is((select owner_id from invitations where id = 'b8000000-0000-4000-8000-0000000000c2'),
  '00000000-0000-4000-8000-0000000000a8'::uuid, 'unknown user references are remapped to the restoring admin');

-- catalog rows that exist under another id are matched by slug
insert into bk values ('catalog', jsonb_build_object('format', 'invitation-platform-backup', 'version', 1, 'tables',
  jsonb_build_object(
    'event_categories', jsonb_build_array((select to_jsonb(c) || jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000d1')
                                           from event_categories c order by sort_order limit 1)),
    'invitations', jsonb_build_array(jsonb_build_object('id', 'b8000000-0000-4000-8000-0000000000d2', 'slug', 'm8-catalog',
                                     'title', 'Catalog', 'category_id', 'b8000000-0000-4000-8000-0000000000d1')))));
select is((restore_backup((select data from bk where name = 'catalog'), 'skip') -> 'tables' -> 'event_categories' ->> 'matched')::int,
  1, 'category from another project matched by slug');
select is((select category_id from invitations where id = 'b8000000-0000-4000-8000-0000000000d2'),
  (select id from event_categories order by sort_order limit 1), 'invitation points at the existing category');

-- ---------------------------------------------------------------------------
-- Copy: new ids, -restored slugs, draft, new guest codes; never collides
-- ---------------------------------------------------------------------------
insert into bk values ('copy1', restore_backup((select data from bk where name = 'backup'), 'copy'));
select is((select data -> 'created_invitations' -> 0 ->> 'slug' from bk where name = 'copy1'), 'm8-party-restored',
  'copy gets a -restored slug');
select is((select status::text from invitations where slug = 'm8-party-restored'), 'draft', 'copy is a draft');
select isnt((select id from invitations where slug = 'm8-party-restored'), 'b8000000-0000-4000-8000-000000000001'::uuid,
  'copy has a new id');
select is((select count(*)::int from guests g join invitations i on i.id = g.invitation_id
           where i.slug = 'm8-party-restored' and g.code not in ('M8CODE01', 'M8CODE02')), 2,
  'copied guests get new codes');
select is((select count(*)::int from rsvp_responses r join guests g on g.id = r.guest_id
           join invitations i on i.id = r.invitation_id where i.slug = 'm8-party-restored'), 1,
  'copied RSVP is linked to the copied guest');
select is((select count(*)::int from media_usages mu join invitations i on i.id = mu.invitation_id
           where i.slug = 'm8-party-restored'), 1, 'copied media usage (no duplicates from the trigger)');
select is((select count(*)::int from guests where invitation_id = 'b8000000-0000-4000-8000-000000000001'), 2,
  'original guests untouched by copy');

insert into bk values ('copy2', restore_backup((select data from bk where name = 'backup'), 'copy'));
select is((select data -> 'created_invitations' -> 0 ->> 'slug' from bk where name = 'copy2'), 'm8-party-restored-2',
  'second copy never collides');
select is((select count(*)::int from (select code from guests group by code having count(*) > 1) d), 0,
  'guest codes stay unique');
select is((select (data -> 'tables' -> 'media_files' ->> 'inserted')::int from bk where name = 'copy2'), 0,
  'copy does not duplicate media files');
reset role;

select * from finish();
rollback;
