-- =============================================================================
-- Core schema: enums, tables, constraints, indexes, updated_at triggers.
-- Row Level Security is enabled in a later migration (..._rls.sql) - every
-- table created here MUST get policies there.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('super_admin', 'admin', 'editor', 'viewer');
create type public.invitation_status as enum ('draft', 'published', 'archived');
create type public.invitation_visibility as enum ('public', 'private');
create type public.rsvp_attendance as enum ('accept', 'decline', 'maybe');
create type public.rsvp_source as enum ('guest', 'manual');
create type public.media_kind as enum ('image', 'video', 'audio', 'embed');

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user. "Administrators" are profiles with an
-- admin role. Public sign-up is disabled in Auth, so rows only appear when
-- the owner creates a user from the Supabase dashboard / CLI.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text,
  role         public.app_role not null default 'viewer',
  status       text not null default 'active' check (status in ('active', 'disabled')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- event_categories
-- ---------------------------------------------------------------------------
create table public.event_categories (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (char_length(btrim(name)) between 2 and 80),
  slug                 text not null unique
                         check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  group_key            text not null
                         check (group_key in ('birthdays', 'weddings', 'family_religious', 'academic_corporate', 'other')),
  description          text check (description is null or char_length(description) <= 500),
  icon                 text check (icon is null or char_length(icon) <= 60),
  recommended_sections text[] not null default '{}',
  is_system            boolean not null default false,
  sort_order           integer not null default 0 check (sort_order >= 0),
  created_by           uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index event_categories_group_name_key on public.event_categories (group_key, lower(name));
create index event_categories_group_idx on public.event_categories (group_key, sort_order);
create trigger event_categories_set_updated_at before update on public.event_categories
  for each row execute function public.set_updated_at();

-- System categories are protected: they cannot be deleted, and their
-- identity (name, slug, group, system flag) cannot change.
create or replace function public.protect_system_categories()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_system then
      raise exception 'System categories cannot be deleted'
        using errcode = 'P0001', hint = 'SYSTEM_CATEGORY_PROTECTED';
    end if;
    return old;
  end if;

  if old.is_system <> new.is_system then
    raise exception 'The system flag of a category cannot be changed'
      using errcode = 'P0001', hint = 'SYSTEM_CATEGORY_PROTECTED';
  end if;
  if old.is_system and (new.name <> old.name or new.slug <> old.slug or new.group_key <> old.group_key) then
    raise exception 'The name, slug and group of a system category cannot be changed'
      using errcode = 'P0001', hint = 'SYSTEM_CATEGORY_PROTECTED';
  end if;
  return new;
end;
$$;
create trigger event_categories_protect_system
  before update or delete on public.event_categories
  for each row execute function public.protect_system_categories();

-- ---------------------------------------------------------------------------
-- templates (separate from invitations; creating an invitation COPIES the
-- template's theme/sections so later template edits never affect it)
-- ---------------------------------------------------------------------------
create table public.templates (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique check (char_length(btrim(name)) between 2 and 80),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id       uuid references public.event_categories (id) on delete restrict,
  description       text,
  theme_json        jsonb not null default '{}'::jsonb check (jsonb_typeof(theme_json) = 'object'),
  sections_json     jsonb not null default '[]'::jsonb check (jsonb_typeof(sections_json) = 'array'),
  preview_image_url text,
  tags              text[] not null default '{}',
  is_system         boolean not null default false,
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index templates_category_idx on public.templates (category_id);
create trigger templates_set_updated_at before update on public.templates
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- invitations
-- ---------------------------------------------------------------------------
create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique
                 check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title        text not null check (char_length(btrim(title)) between 1 and 160),
  category_id  uuid references public.event_categories (id) on delete restrict,
  template_id  uuid references public.templates (id) on delete set null,
  status       public.invitation_status not null default 'draft',
  visibility   public.invitation_visibility not null default 'public',
  owner_id     uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  archived_at  timestamptz,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint invitations_published_at_chk check (status <> 'published' or published_at is not null),
  constraint invitations_archived_at_chk  check (status <> 'archived' or archived_at is not null)
);
create index invitations_status_idx on public.invitations (status) where deleted_at is null;
create index invitations_category_idx on public.invitations (category_id);
create index invitations_template_idx on public.invitations (template_id);
create index invitations_owner_idx on public.invitations (owner_id);
create index invitations_deleted_idx on public.invitations (deleted_at);
create trigger invitations_set_updated_at before update on public.invitations
  for each row execute function public.set_updated_at();

-- Keep published_at / archived_at consistent with status transitions.
create or replace function public.invitations_status_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  if new.status = 'archived' and new.archived_at is null then
    new.archived_at := now();
  end if;
  if new.status <> 'archived' then
    new.archived_at := null;
  end if;
  return new;
end;
$$;
create trigger invitations_status_timestamps
  before insert or update of status on public.invitations
  for each row execute function public.invitations_status_timestamps();

-- ---------------------------------------------------------------------------
-- event_details (1:1)
-- ---------------------------------------------------------------------------
create table public.event_details (
  invitation_id  uuid primary key references public.invitations (id) on delete cascade,
  event_label    text,
  celebrant_name text,
  couple_name_1  text,
  couple_name_2  text,
  host_names     text,
  message        text check (message is null or char_length(message) <= 4000),
  start_at       timestamptz,
  end_at         timestamptz,
  time_zone      text not null default 'Asia/Manila',
  venue_name     text,
  address        text,
  maps_url       text check (maps_url is null or maps_url ~* '^https?://'),
  latitude       numeric(9, 6) check (latitude is null or latitude between -90 and 90),
  longitude      numeric(9, 6) check (longitude is null or longitude between -180 and 180),
  dress_code     text,
  instructions   text check (instructions is null or char_length(instructions) <= 4000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint event_details_time_order_chk check (end_at is null or start_at is null or end_at >= start_at),
  constraint event_details_latlng_pair_chk check ((latitude is null) = (longitude is null))
);
create index event_details_start_idx on public.event_details (start_at);
create trigger event_details_set_updated_at before update on public.event_details
  for each row execute function public.set_updated_at();

-- IANA time zone validation (pg_timezone_names is not usable in a CHECK).
create or replace function public.validate_time_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Invalid IANA time zone: %', new.time_zone using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger event_details_validate_tz
  before insert or update of time_zone on public.event_details
  for each row execute function public.validate_time_zone();

-- ---------------------------------------------------------------------------
-- theme_settings (1:1)
-- ---------------------------------------------------------------------------
create table public.theme_settings (
  invitation_id       uuid primary key references public.invitations (id) on delete cascade,
  palette             jsonb not null default '{}'::jsonb check (jsonb_typeof(palette) = 'object'),
  font_pair_preset    text not null default 'playfair-lato'
                        check (font_pair_preset ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  advanced_typography jsonb check (advanced_typography is null or jsonb_typeof(advanced_typography) = 'object'),
  background          jsonb not null default '{}'::jsonb check (jsonb_typeof(background) = 'object'),
  button_style        text not null default 'pill'
                        check (button_style in ('solid', 'outline', 'pill', 'soft', 'ghost')),
  animation_level     text not null default 'subtle'
                        check (animation_level in ('none', 'subtle', 'moderate', 'rich')),
  decorations         jsonb not null default '[]'::jsonb check (jsonb_typeof(decorations) = 'array'),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create trigger theme_settings_set_updated_at before update on public.theme_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- invitation_sections
-- ---------------------------------------------------------------------------
create table public.invitation_sections (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations (id) on delete cascade,
  type          text not null check (type ~ '^[a-z][a-z0-9_]{1,40}$'),
  title         text,
  sort_order    integer not null default 0 check (sort_order >= 0),
  is_visible    boolean not null default true,
  content       jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, invitation_id)
);
create index invitation_sections_order_idx on public.invitation_sections (invitation_id, sort_order);
create trigger invitation_sections_set_updated_at before update on public.invitation_sections
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- media_files / media_usages
-- ---------------------------------------------------------------------------
create table public.media_files (
  id               uuid primary key default gen_random_uuid(),
  kind             public.media_kind not null,
  storage_bucket   text not null default 'media',
  storage_key      text,
  embed_url        text check (embed_url is null or embed_url ~* '^https://'),
  mime_type        text,
  size_bytes       bigint check (size_bytes is null or (size_bytes >= 0 and size_bytes <= 52428800)),
  width            integer check (width is null or width > 0),
  height           integer check (height is null or height > 0),
  duration_seconds numeric(10, 2) check (duration_seconds is null or duration_seconds >= 0),
  variants         jsonb not null default '{}'::jsonb check (jsonb_typeof(variants) = 'object'),
  caption          text check (caption is null or char_length(caption) <= 500),
  alt_text         text check (alt_text is null or char_length(alt_text) <= 300),
  uploader_id      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint media_files_source_chk check (
    (kind = 'embed' and embed_url is not null)
    or (kind <> 'embed' and storage_key is not null)
  ),
  unique (storage_bucket, storage_key)
);
create index media_files_kind_idx on public.media_files (kind, created_at desc);
create trigger media_files_set_updated_at before update on public.media_files
  for each row execute function public.set_updated_at();

create table public.media_usages (
  id               uuid primary key default gen_random_uuid(),
  media_id         uuid not null references public.media_files (id) on delete restrict,
  invitation_id    uuid not null references public.invitations (id) on delete cascade,
  section_id       uuid,
  role             text not null
                     check (role in ('cover', 'hero', 'gallery', 'video', 'music', 'background', 'og_image', 'program', 'profile', 'other')),
  sort_order       integer not null default 0 check (sort_order >= 0),
  crop             jsonb check (crop is null or jsonb_typeof(crop) = 'object'),
  focal_point      jsonb check (focal_point is null or jsonb_typeof(focal_point) = 'object'),
  caption_override text,
  created_at       timestamptz not null default now(),
  -- a section-scoped usage must belong to a section of the SAME invitation
  foreign key (section_id, invitation_id)
    references public.invitation_sections (id, invitation_id) on delete cascade
);
create index media_usages_media_idx on public.media_usages (media_id);
create index media_usages_invitation_idx on public.media_usages (invitation_id, role, sort_order);
create index media_usages_section_idx on public.media_usages (section_id);

-- ---------------------------------------------------------------------------
-- program_items
-- ---------------------------------------------------------------------------
create table public.program_items (
  id             uuid primary key default gen_random_uuid(),
  invitation_id  uuid not null references public.invitations (id) on delete cascade,
  starts_at      timestamptz,
  time_label     text check (time_label is null or char_length(time_label) <= 40),
  title          text not null check (char_length(btrim(title)) between 1 and 160),
  description    text check (description is null or char_length(description) <= 2000),
  location       text,
  image_media_id uuid references public.media_files (id) on delete restrict,
  sort_order     integer not null default 0 check (sort_order >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index program_items_order_idx on public.program_items (invitation_id, sort_order);
create index program_items_media_idx on public.program_items (image_media_id);
create trigger program_items_set_updated_at before update on public.program_items
  for each row execute function public.set_updated_at();

-- Media deletion guard: blocked while any NON-DELETED invitation uses the file.
-- Usages that only belong to soft-deleted invitations are cleaned up so the
-- FK (ON DELETE RESTRICT) does not block; the FK stays as a hard backstop.
create or replace function public.guard_media_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(distinct i.id) into v_count
  from (
    select mu.invitation_id from public.media_usages mu where mu.media_id = old.id
    union all
    select p.invitation_id from public.program_items p where p.image_media_id = old.id
  ) u
  join public.invitations i on i.id = u.invitation_id
  where i.deleted_at is null;

  if v_count > 0 then
    raise exception 'This media file is used by % active invitation(s) and cannot be deleted', v_count
      using errcode = 'P0001', hint = 'MEDIA_IN_USE';
  end if;

  delete from public.media_usages where media_id = old.id;
  update public.program_items set image_media_id = null where image_media_id = old.id;
  return old;
end;
$$;
create trigger media_files_guard_delete
  before delete on public.media_files
  for each row execute function public.guard_media_delete();

-- ---------------------------------------------------------------------------
-- rsvp_settings (1:1)
-- ---------------------------------------------------------------------------
create table public.rsvp_settings (
  invitation_id      uuid primary key references public.invitations (id) on delete cascade,
  enabled            boolean not null default true,
  deadline           timestamptz,
  max_per_guest      integer not null default 1 check (max_per_guest between 1 and 50),
  allow_plus_one     boolean not null default false,
  attendance_options public.rsvp_attendance[] not null default '{accept,decline}'
                       check (cardinality(attendance_options) >= 1),
  require_guest_code boolean not null default false,
  custom_questions   jsonb not null default '[]'::jsonb check (jsonb_typeof(custom_questions) = 'array'),
  meal_options       text[] not null default '{}',
  collect_email      boolean not null default false,
  collect_phone      boolean not null default false,
  collect_meal       boolean not null default false,
  collect_dietary    boolean not null default false,
  collect_requests   boolean not null default false,
  collect_message    boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger rsvp_settings_set_updated_at before update on public.rsvp_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- guests (belong to exactly one invitation; never copied on duplicate)
-- ---------------------------------------------------------------------------
create table public.guests (
  id               uuid primary key default gen_random_uuid(),
  invitation_id    uuid not null references public.invitations (id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 1 and 200),
  email            text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone            text check (phone is null or phone ~ '^[0-9+()\-\s.]{5,30}$'),
  code             text not null unique check (code ~ '^[A-Z0-9]{4,16}$'),
  allowed_seats    integer not null default 1 check (allowed_seats between 1 and 50),
  plus_one_allowed boolean not null default false,
  table_name       text,
  notes            text,
  checked_in_at    timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, invitation_id)
);
create index guests_invitation_idx on public.guests (invitation_id, name);
create trigger guests_set_updated_at before update on public.guests
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- rsvp_responses (one ACTIVE response per guest; later submissions update it)
-- ---------------------------------------------------------------------------
create table public.rsvp_responses (
  id               uuid primary key default gen_random_uuid(),
  invitation_id    uuid not null references public.invitations (id) on delete cascade,
  guest_id         uuid,
  respondent_name  text not null check (char_length(btrim(respondent_name)) between 1 and 200),
  respondent_email text check (respondent_email is null or respondent_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  respondent_phone text,
  attendance       public.rsvp_attendance not null,
  attendee_count   integer not null default 1 check (attendee_count between 0 and 50),
  companions       jsonb not null default '[]'::jsonb check (jsonb_typeof(companions) = 'array'),
  meal             text,
  dietary          text,
  requests         text check (requests is null or char_length(requests) <= 2000),
  message          text check (message is null or char_length(message) <= 2000),
  answers          jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  ip_hash          text,
  source           public.rsvp_source not null default 'guest',
  submitted_at     timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  constraint rsvp_decline_count_chk check (attendance <> 'decline' or attendee_count = 0),
  constraint rsvp_accept_count_chk  check (attendance <> 'accept' or attendee_count >= 1),
  -- guest must belong to the same invitation; if the guest is removed the
  -- response is kept but detached
  foreign key (guest_id, invitation_id)
    references public.guests (id, invitation_id) on delete set null (guest_id)
);
create unique index rsvp_responses_one_active_per_guest
  on public.rsvp_responses (guest_id) where guest_id is not null and deleted_at is null;
create index rsvp_responses_invitation_idx on public.rsvp_responses (invitation_id, submitted_at desc);
create trigger rsvp_responses_set_updated_at before update on public.rsvp_responses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid references public.profiles (id) on delete cascade, -- null = all admins
  invitation_id uuid references public.invitations (id) on delete cascade,
  type          text not null check (type ~ '^[a-z][a-z0-9_.]{1,60}$'),
  title         text not null,
  body          text,
  payload       jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index notifications_unread_idx on public.notifications (recipient_id, created_at desc) where read_at is null;
create index notifications_invitation_idx on public.notifications (invitation_id);

-- ---------------------------------------------------------------------------
-- audit_logs (append-only; written by triggers)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id            bigint generated always as identity primary key,
  actor_id      uuid,          -- no FK: logs must survive user removal
  actor_email   text,
  action        text not null check (action ~ '^[a-z_]{2,40}$'),
  entity        text not null,
  entity_id     uuid,
  invitation_id uuid,          -- no FK: logs must survive hard deletes
  summary       text,
  diff          jsonb,
  ip            text,
  created_at    timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index audit_logs_invitation_idx on public.audit_logs (invitation_id);

create or replace function public.audit_logs_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;
create trigger audit_logs_no_update before update on public.audit_logs
  for each row execute function public.audit_logs_immutable();
