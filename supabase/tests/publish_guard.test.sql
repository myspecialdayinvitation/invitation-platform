-- =============================================================================
-- Publish guard (pgTAP): an invitation cannot be published without a title,
-- an event start date/time and at least one visible content section.
-- The guard is a DEFERRED constraint trigger, so each case forces it with
-- SET CONSTRAINTS ... IMMEDIATE inside a savepoint.
-- Everything runs inside a transaction that is ROLLED BACK.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(7);

insert into public.invitations (id, slug, title, status) values
  ('49000000-0000-4000-8000-000000000001', 'pg-guard-empty', 'Empty party', 'draft'),
  ('49000000-0000-4000-8000-000000000002', 'pg-guard-nodate', 'No date party', 'draft'),
  ('49000000-0000-4000-8000-000000000003', 'pg-guard-cover', 'Cover only party', 'draft'),
  ('49000000-0000-4000-8000-000000000004', 'pg-guard-ok', 'Complete party', 'draft'),
  ('49000000-0000-4000-8000-000000000005', 'pg-guard-live', 'Already live', 'published');
insert into public.event_details (invitation_id, start_at, time_zone) values
  ('49000000-0000-4000-8000-000000000001', now() + interval '10 days', 'Asia/Manila'),
  ('49000000-0000-4000-8000-000000000002', null, 'Asia/Manila'),
  ('49000000-0000-4000-8000-000000000003', now() + interval '10 days', 'Asia/Manila'),
  ('49000000-0000-4000-8000-000000000004', now() + interval '10 days', 'Asia/Manila');
insert into public.invitation_sections (invitation_id, type, sort_order, is_visible) values
  ('49000000-0000-4000-8000-000000000002', 'hero', 0, true),
  ('49000000-0000-4000-8000-000000000003', 'cover', 0, true),
  ('49000000-0000-4000-8000-000000000003', 'music', 1, true),
  ('49000000-0000-4000-8000-000000000003', 'hero', 2, false),
  ('49000000-0000-4000-8000-000000000004', 'hero', 0, true);

set constraints public.invitations_publish_guard immediate;

select throws_ok(
  $$update public.invitations set status = 'published' where id = '49000000-0000-4000-8000-000000000001'$$,
  'P0001', 'Add at least one visible section before publishing - guests would see an empty page.',
  'publishing an invitation without sections is refused');

select throws_ok(
  $$update public.invitations set status = 'published' where id = '49000000-0000-4000-8000-000000000002'$$,
  'P0001', 'Set the event date and start time before publishing.',
  'publishing without an event date is refused');

select throws_ok(
  $$update public.invitations set status = 'published' where id = '49000000-0000-4000-8000-000000000003'$$,
  'P0001', 'Add at least one visible section before publishing - guests would see an empty page.',
  'cover, music and hidden sections do not count as content');

select lives_ok(
  $$update public.invitations set status = 'published' where id = '49000000-0000-4000-8000-000000000004'$$,
  'a complete invitation can be published');

select lives_ok(
  $$update public.invitations set title = 'Still live' where id = '49000000-0000-4000-8000-000000000005'$$,
  'existing live invitations can still be edited');

select lives_ok(
  $$update public.invitations set status = 'draft' where id = '49000000-0000-4000-8000-000000000005'$$,
  'unpublishing is always allowed');

-- deferred by default: publish first, add the section later in the same transaction
set constraints public.invitations_publish_guard deferred;
update public.invitations set status = 'published' where id = '49000000-0000-4000-8000-000000000001';
insert into public.invitation_sections (invitation_id, type, sort_order, is_visible)
  values ('49000000-0000-4000-8000-000000000001', 'welcome', 0, true);
select lives_ok($$set constraints public.invitations_publish_guard immediate$$,
  'checked at commit: sections added later in the same transaction count');

select * from finish();
rollback;
