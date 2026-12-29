-- =============================================================================
-- M3/M4 builder tests (pgTAP): save_invitation, duplicate_invitation with the
-- new columns, section_snippets security, theme constraints.
-- Everything runs inside a transaction that is ROLLED BACK.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(24);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'builder-admin@local.test', '', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'builder-viewer@local.test', '', now(), now(), now());
update profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000000a2';

-- ---------------------------------------------------------------------------
-- As admin
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true); end $$;
set local role authenticated;

select lives_ok($$
  select public.save_invitation('40000000-0000-4000-8000-000000000001', '{
    "invitation": {"slug": "builder-a", "title": "Invitation A", "visibility": "public"},
    "event": {"celebrant_name": "Ava", "time_zone": "America/New_York", "start_at": "2027-03-14T14:00:00Z",
              "motif": "Garden", "contact_phone": "+63 917 123 4567", "contact_email": "host@example.com"},
    "theme": {"palette": {"primary": "#B84A77"}, "font_pair_preset": "great-vibes-quicksand", "button_style": "pill",
              "animation_level": "lively", "decorations": ["particles"], "options": {"ornament": "crown"}},
    "rsvp": {"enabled": true, "max_per_guest": 3, "attendance_options": ["accept","decline","maybe"],
             "custom_questions": [{"id":"q1","label":"Song?","type":"text","required":false,"options":[]}]},
    "sections": [
      {"id": "50000000-0000-4000-8000-000000000001", "type": "hero", "title": null, "is_visible": true, "content": {"headline": "Ava"}},
      {"id": "50000000-0000-4000-8000-000000000002", "type": "gallery", "title": "Photos", "is_visible": true, "content": {"images": []}},
      {"id": "50000000-0000-4000-8000-000000000003", "type": "faq", "title": "FAQ", "is_visible": false, "content": {}}
    ],
    "program": [
      {"id": "60000000-0000-4000-8000-000000000001", "time_label": "3:00 PM", "title": "Welcome", "image_url": "https://example.com/a.jpg"}
    ]
  }'::jsonb)
$$, 'admin can create an invitation with save_invitation');

select is((select count(*)::int from invitation_sections where invitation_id = '40000000-0000-4000-8000-000000000001'), 3,
  'sections saved');
select is((select string_agg(type, ',' order by sort_order) from invitation_sections
           where invitation_id = '40000000-0000-4000-8000-000000000001'), 'hero,gallery,faq',
  'sort order follows array position');
select is((select time_zone || '|' || motif || '|' || contact_email from event_details
           where invitation_id = '40000000-0000-4000-8000-000000000001'), 'America/New_York|Garden|host@example.com',
  'event details saved incl. new fields');
select is((select options ->> 'ornament' from theme_settings where invitation_id = '40000000-0000-4000-8000-000000000001'),
  'crown', 'theme options saved');
select is((select owner_id from invitations where id = '40000000-0000-4000-8000-000000000001'),
  '00000000-0000-4000-8000-0000000000a2'::uuid, 'owner is the creating admin');

-- second invitation B (to prove isolation)
select lives_ok($$
  select public.save_invitation('40000000-0000-4000-8000-000000000002', '{
    "invitation": {"slug": "builder-b", "title": "Invitation B"},
    "sections": [{"id": "50000000-0000-4000-8000-0000000000b1", "type": "hero", "content": {"headline": "Ben"}}]
  }'::jsonb)
$$, 'second invitation saved');

-- update A: reorder, remove faq, add welcome; try to hijack B's section id
select lives_ok($$
  select public.save_invitation('40000000-0000-4000-8000-000000000001', '{
    "invitation": {"slug": "builder-a", "title": "Invitation A v2"},
    "sections": [
      {"id": "50000000-0000-4000-8000-000000000002", "type": "gallery", "title": "Photos", "is_visible": true, "content": {}},
      {"id": "50000000-0000-4000-8000-000000000001", "type": "hero", "is_visible": true, "content": {"headline": "Ava!"}},
      {"id": "50000000-0000-4000-8000-000000000004", "type": "welcome", "content": {"body": "Hi"}},
      {"id": "50000000-0000-4000-8000-0000000000b1", "type": "hero", "content": {"headline": "HIJACKED"}}
    ],
    "program": []
  }'::jsonb)
$$, 'update with reorder/remove/add succeeds');

select is((select string_agg(type, ',' order by sort_order) from invitation_sections
           where invitation_id = '40000000-0000-4000-8000-000000000001'), 'gallery,hero,welcome',
  'removed section deleted, new one added, order updated');
select is((select content ->> 'headline' from invitation_sections where id = '50000000-0000-4000-8000-0000000000b1'),
  'Ben', 'a section id from another invitation is never modified (data isolation)');
select is((select invitation_id from invitation_sections where id = '50000000-0000-4000-8000-0000000000b1'),
  '40000000-0000-4000-8000-000000000002'::uuid, 'foreign section stays in its own invitation');
select is((select count(*)::int from program_items where invitation_id = '40000000-0000-4000-8000-000000000001'), 0,
  'program items removed when omitted from the array');
select is((select title from invitations where id = '40000000-0000-4000-8000-000000000002'), 'Invitation B',
  'editing A does not change B');
select is((select time_zone from event_details where invitation_id = '40000000-0000-4000-8000-000000000001'),
  'America/New_York', 'omitting a part (event) leaves it unchanged');

select throws_ok($$
  select public.save_invitation('40000000-0000-4000-8000-000000000003', '{
    "invitation": {"slug": "builder-a", "title": "Dup slug"}}'::jsonb)
$$, '23505', null, 'duplicate slug is rejected');

select throws_ok($$
  select public.save_invitation('40000000-0000-4000-8000-000000000001', '{
    "invitation": {"slug": "builder-a", "title": "A"}, "event": {"time_zone": "Mars/Base"}}'::jsonb)
$$, '22023', null, 'invalid IANA zone rejected');

select throws_ok($$
  update theme_settings set animation_level = 'rich' where invitation_id = '40000000-0000-4000-8000-000000000001'
$$, '23514', null, 'animation level limited to none/subtle/lively');

-- duplicate copies the new columns, never guests
reset role;
insert into program_items (invitation_id, title, image_url, sort_order)
values ('40000000-0000-4000-8000-000000000001', 'Cake', 'https://example.com/cake.jpg', 0);
insert into guests (invitation_id, name, code) values ('40000000-0000-4000-8000-000000000001', 'Guest One', 'BLDR0001');
set local role authenticated;
select lives_ok($$ select public.duplicate_invitation('40000000-0000-4000-8000-000000000001', 'builder-a-copy') $$,
  'duplicate works');
select ok(
  (select t.options ->> 'ornament' = 'crown' and d.motif = 'Garden' and p.image_url = 'https://example.com/cake.jpg'
   from invitations i
   join theme_settings t on t.invitation_id = i.id
   join event_details d on d.invitation_id = i.id
   join program_items p on p.invitation_id = i.id
   where i.slug = 'builder-a-copy'),
  'duplicate copies theme options, motif and program image URLs');
select is((select count(*)::int from guests g join invitations i on i.id = g.invitation_id where i.slug = 'builder-a-copy'), 0,
  'duplicate copies no guests');

-- snippets
select lives_ok($$ insert into section_snippets (name, type, content) values ('My FAQ', 'faq', '{"items":[]}') $$,
  'admin can save a reusable section');
reset role;

-- ---------------------------------------------------------------------------
-- As viewer (non-admin) and anon
-- ---------------------------------------------------------------------------
do $$ begin perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true); end $$;
set local role authenticated;
select throws_ok($$ select public.save_invitation(gen_random_uuid(), '{"invitation":{"slug":"nope-x","title":"x"}}'::jsonb) $$,
  '42501', null, 'non-admin cannot save invitations');
select is((select count(*)::int from section_snippets), 0, 'non-admin cannot read reusable sections');
reset role;

set local role anon;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', true); end $$;
select ok(not has_function_privilege('anon', 'public.save_invitation(uuid, jsonb)', 'execute'),
  'anon cannot execute save_invitation');
reset role;

select * from finish();
rollback;
