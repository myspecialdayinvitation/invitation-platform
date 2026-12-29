# 03 - Database documentation

> **Scope.** The Supabase Postgres database behind the invitation platform: schemas, enums, migrations,
> every table in `public`, Row Level Security, grants, storage, functions and triggers.
>
> **Source of truth.** Column lists, constraints, indexes, policies, grants, function privileges and
> triggers in this document were **generated from the local database** (`supabase_db_invitation-platform`,
> all 11 migrations applied - verified in `supabase_migrations.schema_migrations`) using read-only
> queries against `pg_catalog`, `information_schema` and `pg_policies`. Descriptions of behaviour were
> read from the migration source in [`supabase/migrations/`](../supabase/migrations/). Where the local
> database and the migration files differ, the database is documented and the difference is called out
> (see [section 9](#9-local-database-vs-migrations---differences-and-caveats)).
>
> Expressions are shown the way Postgres prints them (`pg_get_expr`, `pg_get_constraintdef`), so they look
> slightly different from the migration source (casts such as `::text`, `= ANY (ARRAY[...])` for `IN`).

## Contents

1. [Overview](#1-overview)
2. [Access model in one page](#2-access-model-in-one-page)
3. [Entity-relationship diagram](#3-entity-relationship-diagram)
4. [Tables (public schema)](#4-tables-public-schema)
5. [Storage](#5-storage)
6. [Functions](#6-functions)
7. [Triggers](#7-triggers)
8. [Audit log immutability and the privacy-redaction exception](#8-audit-log-immutability-and-the-privacy-redaction-exception)
9. [Local database vs migrations - differences and caveats](#9-local-database-vs-migrations---differences-and-caveats)

---

## 1. Overview

### 1.1 Schemas

| Schema                                                                           | Owner of the content      | Used for                                                                       |
| -------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------ |
| `public`                                                                         | this project (migrations) | all application tables, enums and functions (20 tables, 7 enums, 39 functions) |
| `auth`                                                                           | Supabase Auth             | `auth.users`; the project adds one trigger (`on_auth_user_created`) on it      |
| `storage`                                                                        | Supabase Storage          | bucket `media` and four policies on `storage.objects` added by the project     |
| `extensions`                                                                     | Supabase                  | `gen_random_bytes()` (pgcrypto) used by `generate_guest_code()`                |
| `supabase_migrations`                                                            | Supabase CLI              | applied migration versions                                                     |
| `realtime` / `_realtime`                                                         | Supabase Realtime         | publication `supabase_realtime` includes `public.notifications`                |
| others (`graphql`, `graphql_public`, `pgbouncer`, `supabase_functions`, `vault`) | Supabase                  | not used directly by the project                                               |

### 1.2 Enums (`public`)

| Enum                    | Values (in order)                          | Used by                                                           |
| ----------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| `app_role`              | `super_admin`, `admin`, `editor`, `viewer` | `profiles.role` (only `super_admin` / `admin` pass `is_admin()`)  |
| `invitation_status`     | `draft`, `published`, `archived`           | `invitations.status`                                              |
| `invitation_visibility` | `public`, `private`                        | `invitations.visibility`                                          |
| `rsvp_attendance`       | `accept`, `decline`, `maybe`               | `rsvp_responses.attendance`, `rsvp_settings.attendance_options[]` |
| `rsvp_source`           | `guest`, `manual`                          | `rsvp_responses.source`                                           |
| `media_kind`            | `image`, `video`, `audio`, `embed`         | `media_files.kind`                                                |
| `wish_status`           | `pending`, `approved`, `hidden`            | `wishes.status` (added in `20261229001000`)                       |

### 1.3 Migrations (applied in this order)

| #   | File                                          | Purpose                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `20261229000100_core_schema.sql`              | Enums, all core tables (profiles, categories, templates, invitations and children, media, guests, RSVPs, notifications, audit_logs), constraints, indexes, `set_updated_at` / status / time-zone / system-category / media-delete-guard triggers, `audit_logs_immutable`.                                                                                                                         |
| 2   | `20261229000200_rls.sql`                      | `is_admin()`, `is_invitation_public()`, `is_media_public()`; enables RLS on every table; admin-all and public-read policies; revokes anon on private tables.                                                                                                                                                                                                                                      |
| 3   | `20261229000300_functions.sql`                | `handle_new_user` bootstrap trigger on `auth.users`, `audit_row_change` audit triggers, `notify_new_rsvp`, `duplicate_invitation()`, `dashboard_stats()`.                                                                                                                                                                                                                                         |
| 4   | `20261229000400_storage.sql`                  | Public `media` bucket (50 MB, MIME allow-list) and admin-only `storage.objects` policies.                                                                                                                                                                                                                                                                                                         |
| 5   | `20261229000500_api_grants.sql`               | Revokes everything from `anon`/`authenticated`, then grants exactly what the app needs; `service_role` gets all.                                                                                                                                                                                                                                                                                  |
| 6   | `20261229000600_builder.sql`                  | `theme_settings.options`, animation levels `none/subtle/lively`, event contact/motif fields, `program_items.image_url`, `section_snippets` table, `save_invitation()`, new `duplicate_invitation()`.                                                                                                                                                                                              |
| 7   | `20261229000700_refresh_system_templates.sql` | Data only: upserts the 14 system templates (only rows with `is_system`).                                                                                                                                                                                                                                                                                                                          |
| 8   | `20261229000800_media_library.sql`            | `media_files.original_name`, `logo` usage role, `refresh_section_media()` + sync trigger, `media_where_used()`, `media_replace_file()`, media audit trigger, variant-aware storage delete policy; re-creates `save_invitation()` / `duplicate_invitation()`.                                                                                                                                      |
| 9   | `20261229000900_guests_rsvp.sql`              | RSVP columns (`is_test`, `device_hash`, `consent_at`, generated `email_norm` / `phone_norm`), guest columns, RSVP settings privacy fields, `rsvp_rate_events` + `rsvp_rate_hit()`, `generate_guest_code()`, `rsvp_submit_core()` / `rsvp_lookup_core()`, test-RSVP helpers, `rsvp_stats()`, new `dashboard_stats()`; drops the `rsvp_responses_notify` trigger; adds `notifications` to Realtime. |
| 10  | `20261229001000_sharing_privacy_wishes.sql`   | Private invitations hidden from anon REST, `wish_status` + `wishes`, `wish_submit_core()`, `get_invitation_for_guest_core()`, `site_rebuild_requests`, `app_settings`, `invitations.guest_data_purged_at`, redaction-aware `audit_logs_immutable()`, `purge_guest_pii()`, `erase_guest_data()`.                                                                                                   |
| 11  | `20261229001100_backup_restore.sql`           | `backup_remap_column()`, `restore_backup_table()`, `restore_backup()` (JSON backup restore with skip / overwrite / copy strategies and dry run).                                                                                                                                                                                                                                                  |

### 1.4 Tables at a glance

| Table                   | Purpose                                                   | Rows readable by `anon` (REST)                               |
| ----------------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| `profiles`              | One row per auth user; role + status                      | never                                                        |
| `event_categories`      | Event categories (system + custom)                        | never                                                        |
| `templates`             | Invitation templates (theme + section skeleton)           | never                                                        |
| `section_snippets`      | Reusable saved builder sections                           | never                                                        |
| `invitations`           | Invitation header (slug, status, visibility, soft delete) | published + public + not deleted                             |
| `event_details`         | 1:1 event data (date, venue, contact)                     | when invitation is public                                    |
| `theme_settings`        | 1:1 theme                                                 | when invitation is public                                    |
| `rsvp_settings`         | 1:1 RSVP configuration                                    | when invitation is public                                    |
| `invitation_sections`   | Ordered content sections (jsonb)                          | visible sections of public invitations                       |
| `program_items`         | Event programme / timeline                                | when invitation is public                                    |
| `media_files`           | Media library metadata                                    | files used by a public invitation                            |
| `media_usages`          | Where a media file is used                                | when invitation is public                                    |
| `guests`                | Guest list with codes                                     | never                                                        |
| `rsvp_responses`        | RSVP answers                                              | never                                                        |
| `wishes`                | Moderated guestbook                                       | approved wishes of public invitations (display columns only) |
| `notifications`         | Admin notifications (Realtime)                            | never                                                        |
| `audit_logs`            | Append-only activity log                                  | never                                                        |
| `rsvp_rate_events`      | Rate-limit sliding window                                 | never (service_role only)                                    |
| `site_rebuild_requests` | Link-preview rebuild log                                  | never                                                        |
| `app_settings`          | Key/value settings (e.g. retention days)                  | never                                                        |

---

## 2. Access model in one page

- **Roles.** `anon` (public website, no session), `authenticated` (any signed-in user - but RLS only lets
  _admins_ through), `service_role` (Edge Functions / scripts; bypasses RLS).
- **Admin** = `public.is_admin()`: a `profiles` row with `id = auth.uid()`, `role in ('super_admin','admin')`
  and `status = 'active'`. `editor` and `viewer` accounts have no data access beyond reading their own profile.
- **Every table has RLS enabled** (none uses `FORCE ROW LEVEL SECURITY`). Admin tables have a single
  `FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin())` policy.
- **Public content** is readable by `anon`/`authenticated` only for invitations that are
  `status = 'published' AND visibility = 'public' AND deleted_at IS NULL` (via `is_invitation_public()` /
  `is_media_public()` for child tables).
- **Private invitations** are never readable through REST by `anon`; they are served only by
  `get_invitation_for_guest_core()` (executable by `service_role` only, i.e. an Edge Function) for a valid guest code.
- **Guest writes** (RSVPs, wishes) never go through table grants: `anon` has no INSERT anywhere. Edge Functions
  call `rsvp_submit_core()` / `wish_submit_core()` with the service role after their own validation and
  `rsvp_rate_hit()` rate limiting.
- **Grants are explicit** (`20261229000500_api_grants.sql`): the Supabase default privileges in schema
  `public` would otherwise give `anon`/`authenticated` full rights on new tables, so every migration that adds
  a table revokes and re-grants explicitly.

---

## 3. Entity-relationship diagram

Attribute lists are intentionally short (keys and a few important columns). `auth_users` stands for
`auth.users`. Relationships to `auth_users` other than `profiles` are `ON DELETE SET NULL` audit/actor columns.

```mermaid
erDiagram
    auth_users ||--|| profiles : "bootstrap trigger"
    profiles ||--o{ invitations : owns
    profiles ||--o{ event_categories : created_by
    profiles ||--o{ media_files : uploader
    profiles ||--o{ section_snippets : created_by
    profiles ||--o{ notifications : recipient
    event_categories ||--o{ templates : categorises
    event_categories ||--o{ invitations : categorises
    templates ||--o{ invitations : "copied from"
    invitations ||--o| event_details : has
    invitations ||--o| theme_settings : has
    invitations ||--o| rsvp_settings : has
    invitations ||--o{ invitation_sections : contains
    invitations ||--o{ program_items : schedules
    invitations ||--o{ media_usages : uses
    invitations ||--o{ guests : invites
    invitations ||--o{ rsvp_responses : receives
    invitations ||--o{ wishes : receives
    invitations ||--o{ notifications : about
    invitation_sections ||--o{ media_usages : "section scoped"
    media_files ||--o{ media_usages : "used as"
    media_files ||--o{ program_items : image
    guests ||--o{ rsvp_responses : answers
    guests ||--o{ wishes : writes
    auth_users ||--o{ wishes : moderated_by
    auth_users ||--o{ site_rebuild_requests : requested_by
    auth_users ||--o{ app_settings : updated_by

    auth_users {
        uuid id PK
        text email
    }
    profiles {
        uuid id PK
        text email
        app_role role
        text status
    }
    event_categories {
        uuid id PK
        text slug UK
        text group_key
        boolean is_system
        uuid created_by FK
    }
    templates {
        uuid id PK
        text slug UK
        uuid category_id FK
        jsonb theme_json
        jsonb sections_json
    }
    section_snippets {
        uuid id PK
        text type
        jsonb content
        uuid created_by FK
    }
    invitations {
        uuid id PK
        text slug UK
        uuid category_id FK
        uuid template_id FK
        uuid owner_id FK
        invitation_status status
        invitation_visibility visibility
        timestamptz deleted_at
        timestamptz guest_data_purged_at
    }
    event_details {
        uuid invitation_id PK
        timestamptz start_at
        timestamptz end_at
        text time_zone
    }
    theme_settings {
        uuid invitation_id PK
        jsonb palette
        jsonb options
    }
    rsvp_settings {
        uuid invitation_id PK
        boolean enabled
        timestamptz deadline
        boolean require_guest_code
    }
    invitation_sections {
        uuid id PK
        uuid invitation_id FK
        text type
        int sort_order
        jsonb content
    }
    program_items {
        uuid id PK
        uuid invitation_id FK
        uuid image_media_id FK
        text title
    }
    media_files {
        uuid id PK
        media_kind kind
        text storage_bucket
        text storage_key
        uuid uploader_id FK
    }
    media_usages {
        uuid id PK
        uuid media_id FK
        uuid invitation_id FK
        uuid section_id FK
        text role
    }
    guests {
        uuid id PK
        uuid invitation_id FK
        text code UK
        int allowed_seats
    }
    rsvp_responses {
        uuid id PK
        uuid invitation_id FK
        uuid guest_id FK
        rsvp_attendance attendance
        boolean is_test
        text email_norm
        text phone_norm
    }
    wishes {
        uuid id PK
        uuid invitation_id FK
        uuid guest_id FK
        wish_status status
        uuid moderated_by FK
    }
    notifications {
        uuid id PK
        uuid recipient_id FK
        uuid invitation_id FK
        text type
        timestamptz read_at
    }
    audit_logs {
        bigint id PK
        uuid actor_id
        uuid invitation_id
        text action
        text entity
    }
    rsvp_rate_events {
        bigint id PK
        text bucket
    }
    site_rebuild_requests {
        bigint id PK
        uuid requested_by FK
        text outcome
    }
    app_settings {
        text key PK
        jsonb value
        uuid updated_by FK
    }
```

Notes on the diagram:

- `media_usages (section_id, invitation_id)` references `invitation_sections (id, invitation_id)`, and
  `rsvp_responses` / `wishes (guest_id, invitation_id)` reference `guests (id, invitation_id)`: a composite FK
  guarantees the child belongs to a section/guest of the **same** invitation. On guest deletion only
  `guest_id` is set to null (`ON DELETE SET NULL (guest_id)`), so the response/wish is kept but detached.
- `audit_logs.actor_id` and `audit_logs.invitation_id` deliberately have **no** FK (logs survive user removal
  and hard deletes). `rsvp_rate_events` has no relations.

---

## 4. Tables (public schema)

Every table below has **RLS enabled** (`relrowsecurity = true`, `relforcerowsecurity = false`). Grants are the
table-level privileges from `information_schema.role_table_grants` for the three API roles (column-level
grants are listed where they exist). Tables are in alphabetical order.

Short semantic notes per table (details follow in the generated sections):

- **`app_settings`** - key/value configuration. The migration seeds `guest_data_retention_days = 90`
  (`on conflict do nothing`); admins can change it (the local database currently holds `365`).
- **`audit_logs`** - append-only activity log written by SECURITY DEFINER triggers/functions. A BEFORE UPDATE
  trigger blocks updates except the privacy redaction described in [section 8](#8-audit-log-immutability-and-the-privacy-redaction-exception).
  There is no DELETE trigger: deletes are prevented only by grants (`anon`/`authenticated` have SELECT only).
- **`event_categories`** - system categories (`is_system`) cannot be deleted and their name/slug/group/system
  flag cannot change (`protect_system_categories`, errors carry hint `SYSTEM_CATEGORY_PROTECTED`).
- **`event_details`** - 1:1 with `invitations`; `time_zone` validated against `pg_timezone_names` by trigger.
- **`guests`** - belong to exactly one invitation; `code` is globally unique, default `generate_guest_code(8)`.
  Never copied by `duplicate_invitation()`.
- **`invitations`** - soft delete via `deleted_at`; `published_at` / `archived_at` maintained by trigger
  (`archived_at` is cleared when status leaves `archived`). `guest_data_purged_at` is set by `purge_guest_pii()`.
- **`media_files`** - deleting a file is blocked while a non-deleted invitation uses it (`guard_media_delete`,
  hint `MEDIA_IN_USE`); usages that only belong to trashed invitations are cleaned up first.
- **`media_usages`** - for section-scoped usages kept in sync automatically from section content by
  `refresh_section_media()`.
- **`notifications`** - `recipient_id` null = all admins. Member of the `supabase_realtime` publication.
- **`rsvp_rate_events`** - RLS enabled with **no policies** and no grants for `anon`/`authenticated`: only
  `service_role` (bypasses RLS) uses it, through `rsvp_rate_hit()`.
- **`rsvp_responses`** - at most one active real response per guest (partial unique index excluding
  `is_test` and soft-deleted rows). **Generated columns:** `email_norm = lower(btrim(respondent_email))` and
  `phone_norm = digits of respondent_phone, or NULL` (both `GENERATED ALWAYS ... STORED`) back the
  de-duplication indexes used by `rsvp_submit_core()`.
- **`section_snippets`** - admin-only reusable sections.
- **`site_rebuild_requests`** - written by the `trigger-publish` Edge Function (service role); admins can read.
- **`wishes`** - inserted only via `wish_submit_core()` (no INSERT grant for `anon`/`authenticated`);
  `moderated_at` / `moderated_by` stamped when `status` changes. `anon` can only select the display columns.

### `public.app_settings`

| #   | Column       | Type                       | Null | Default | Generated / identity |
| --- | ------------ | -------------------------- | ---- | ------- | -------------------- |
| 1   | `key`        | `text`                     | no   |         |                      |
| 2   | `value`      | `jsonb`                    | no   |         |                      |
| 3   | `updated_at` | `timestamp with time zone` | no   | `now()` |                      |
| 4   | `updated_by` | `uuid`                     | yes  |         |                      |

**Keys & constraints**

- PK `app_settings_pkey`: `PRIMARY KEY (key)`
- FK `app_settings_updated_by_fkey`: `FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- CHECK constraints (1):
  - `app_settings_key_check`: `CHECK ((key ~ '^[a-z][a-z0-9_]{1,60}$'::text))`

**Indexes**

- `UNIQUE INDEX app_settings_pkey btree (key)`

**RLS policies**

- `app_settings: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- _(none)_

### `public.audit_logs`

| #   | Column          | Type                       | Null | Default | Generated / identity |
| --- | --------------- | -------------------------- | ---- | ------- | -------------------- |
| 1   | `id`            | `bigint`                   | no   |         | IDENTITY ALWAYS      |
| 2   | `actor_id`      | `uuid`                     | yes  |         |                      |
| 3   | `actor_email`   | `text`                     | yes  |         |                      |
| 4   | `action`        | `text`                     | no   |         |                      |
| 5   | `entity`        | `text`                     | no   |         |                      |
| 6   | `entity_id`     | `uuid`                     | yes  |         |                      |
| 7   | `invitation_id` | `uuid`                     | yes  |         |                      |
| 8   | `summary`       | `text`                     | yes  |         |                      |
| 9   | `diff`          | `jsonb`                    | yes  |         |                      |
| 10  | `ip`            | `text`                     | yes  |         |                      |
| 11  | `created_at`    | `timestamp with time zone` | no   | `now()` |                      |

**Keys & constraints**

- PK `audit_logs_pkey`: `PRIMARY KEY (id)`
- CHECK constraints (1):
  - `audit_logs_action_check`: `CHECK ((action ~ '^[a-z_]{2,40}$'::text))`

**Indexes**

- `INDEX audit_logs_created_idx btree (created_at DESC)`
- `INDEX audit_logs_entity_idx btree (entity, entity_id)`
- `INDEX audit_logs_invitation_idx btree (invitation_id)`
- `UNIQUE INDEX audit_logs_pkey btree (id)`

**RLS policies**

- `audit_logs: admin read` - SELECT to `authenticated`; USING `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | SELECT                                                        |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `audit_logs_no_update BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable()`

### `public.event_categories`

| #   | Column                 | Type                       | Null | Default             | Generated / identity |
| --- | ---------------------- | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`                   | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `name`                 | `text`                     | no   |                     |                      |
| 3   | `slug`                 | `text`                     | no   |                     |                      |
| 4   | `group_key`            | `text`                     | no   |                     |                      |
| 5   | `description`          | `text`                     | yes  |                     |                      |
| 6   | `icon`                 | `text`                     | yes  |                     |                      |
| 7   | `recommended_sections` | `text[]`                   | no   | `'{}'::text[]`      |                      |
| 8   | `is_system`            | `boolean`                  | no   | `false`             |                      |
| 9   | `sort_order`           | `integer`                  | no   | `0`                 |                      |
| 10  | `created_by`           | `uuid`                     | yes  |                     |                      |
| 11  | `created_at`           | `timestamp with time zone` | no   | `now()`             |                      |
| 12  | `updated_at`           | `timestamp with time zone` | no   | `now()`             |                      |

**Keys & constraints**

- PK `event_categories_pkey`: `PRIMARY KEY (id)`
- FK `event_categories_created_by_fkey`: `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- UNIQUE `event_categories_slug_key`: `UNIQUE (slug)`
- CHECK constraints (6):
  - `event_categories_description_check`: `CHECK (((description IS NULL) OR (char_length(description) <= 500)))`
  - `event_categories_group_key_check`: `CHECK ((group_key = ANY (ARRAY['birthdays'::text, 'weddings'::text, 'family_religious'::text, 'academic_corporate'::text, 'other'::text])))`
  - `event_categories_icon_check`: `CHECK (((icon IS NULL) OR (char_length(icon) <= 60)))`
  - `event_categories_name_check`: `CHECK (((char_length(btrim(name)) >= 2) AND (char_length(btrim(name)) <= 80)))`
  - `event_categories_slug_check`: `CHECK (((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (char_length(slug) <= 80)))`
  - `event_categories_sort_order_check`: `CHECK ((sort_order >= 0))`

**Indexes**

- `INDEX event_categories_group_idx btree (group_key, sort_order)`
- `UNIQUE INDEX event_categories_group_name_key btree (group_key, lower(name))`
- `UNIQUE INDEX event_categories_pkey btree (id)`
- `UNIQUE INDEX event_categories_slug_key btree (slug)`

**RLS policies**

- `event_categories: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `event_categories_audit AFTER INSERT OR DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION audit_row_change()`
- `event_categories_protect_system BEFORE DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION protect_system_categories()`
- `event_categories_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.event_details`

| #   | Column           | Type                       | Null | Default               | Generated / identity |
| --- | ---------------- | -------------------------- | ---- | --------------------- | -------------------- |
| 1   | `invitation_id`  | `uuid`                     | no   |                       |                      |
| 2   | `event_label`    | `text`                     | yes  |                       |                      |
| 3   | `celebrant_name` | `text`                     | yes  |                       |                      |
| 4   | `couple_name_1`  | `text`                     | yes  |                       |                      |
| 5   | `couple_name_2`  | `text`                     | yes  |                       |                      |
| 6   | `host_names`     | `text`                     | yes  |                       |                      |
| 7   | `message`        | `text`                     | yes  |                       |                      |
| 8   | `start_at`       | `timestamp with time zone` | yes  |                       |                      |
| 9   | `end_at`         | `timestamp with time zone` | yes  |                       |                      |
| 10  | `time_zone`      | `text`                     | no   | `'Asia/Manila'::text` |                      |
| 11  | `venue_name`     | `text`                     | yes  |                       |                      |
| 12  | `address`        | `text`                     | yes  |                       |                      |
| 13  | `maps_url`       | `text`                     | yes  |                       |                      |
| 14  | `latitude`       | `numeric(9,6)`             | yes  |                       |                      |
| 15  | `longitude`      | `numeric(9,6)`             | yes  |                       |                      |
| 16  | `dress_code`     | `text`                     | yes  |                       |                      |
| 17  | `instructions`   | `text`                     | yes  |                       |                      |
| 18  | `created_at`     | `timestamp with time zone` | no   | `now()`               |                      |
| 19  | `updated_at`     | `timestamp with time zone` | no   | `now()`               |                      |
| 20  | `motif`          | `text`                     | yes  |                       |                      |
| 21  | `contact_name`   | `text`                     | yes  |                       |                      |
| 22  | `contact_phone`  | `text`                     | yes  |                       |                      |
| 23  | `contact_email`  | `text`                     | yes  |                       |                      |

**Keys & constraints**

- PK `event_details_pkey`: `PRIMARY KEY (invitation_id)`
- FK `event_details_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (11):
  - `event_details_contact_email_check`: `CHECK (((contact_email IS NULL) OR (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)))`
  - `event_details_contact_name_check`: `CHECK (((contact_name IS NULL) OR (char_length(contact_name) <= 200)))`
  - `event_details_contact_phone_check`: `CHECK (((contact_phone IS NULL) OR (contact_phone ~ '^[0-9+()\-\s.]{5,30}$'::text)))`
  - `event_details_instructions_check`: `CHECK (((instructions IS NULL) OR (char_length(instructions) <= 4000)))`
  - `event_details_latitude_check`: `CHECK (((latitude IS NULL) OR ((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))))`
  - `event_details_latlng_pair_chk`: `CHECK (((latitude IS NULL) = (longitude IS NULL)))`
  - `event_details_longitude_check`: `CHECK (((longitude IS NULL) OR ((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))))`
  - `event_details_maps_url_check`: `CHECK (((maps_url IS NULL) OR (maps_url ~* '^https?://'::text)))`
  - `event_details_message_check`: `CHECK (((message IS NULL) OR (char_length(message) <= 4000)))`
  - `event_details_motif_check`: `CHECK (((motif IS NULL) OR (char_length(motif) <= 200)))`
  - `event_details_time_order_chk`: `CHECK (((end_at IS NULL) OR (start_at IS NULL) OR (end_at >= start_at)))`

**Indexes**

- `UNIQUE INDEX event_details_pkey btree (invitation_id)`
- `INDEX event_details_start_idx btree (start_at)`

**RLS policies**

- `event_details: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `event_details: public read` - SELECT to `anon,authenticated`; USING `is_invitation_public(invitation_id)`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `event_details_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`
- `event_details_validate_tz BEFORE INSERT OR UPDATE OF time_zone FOR EACH ROW EXECUTE FUNCTION validate_time_zone()`

### `public.guests`

| #   | Column             | Type                       | Null | Default                  | Generated / identity |
| --- | ------------------ | -------------------------- | ---- | ------------------------ | -------------------- |
| 1   | `id`               | `uuid`                     | no   | `gen_random_uuid()`      |                      |
| 2   | `invitation_id`    | `uuid`                     | no   |                          |                      |
| 3   | `name`             | `text`                     | no   |                          |                      |
| 4   | `email`            | `text`                     | yes  |                          |                      |
| 5   | `phone`            | `text`                     | yes  |                          |                      |
| 6   | `code`             | `text`                     | no   | `generate_guest_code(8)` |                      |
| 7   | `allowed_seats`    | `integer`                  | no   | `1`                      |                      |
| 8   | `plus_one_allowed` | `boolean`                  | no   | `false`                  |                      |
| 9   | `table_name`       | `text`                     | yes  |                          |                      |
| 10  | `notes`            | `text`                     | yes  |                          |                      |
| 11  | `checked_in_at`    | `timestamp with time zone` | yes  |                          |                      |
| 12  | `created_at`       | `timestamp with time zone` | no   | `now()`                  |                      |
| 13  | `updated_at`       | `timestamp with time zone` | no   | `now()`                  |                      |
| 14  | `group_name`       | `text`                     | yes  |                          |                      |
| 15  | `seat_label`       | `text`                     | yes  |                          |                      |
| 16  | `checked_in_count` | `integer`                  | yes  |                          |                      |

**Keys & constraints**

- PK `guests_pkey`: `PRIMARY KEY (id)`
- FK `guests_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- UNIQUE `guests_code_key`: `UNIQUE (code)`
- UNIQUE `guests_id_invitation_id_key`: `UNIQUE (id, invitation_id)`
- CHECK constraints (10):
  - `guests_allowed_seats_check`: `CHECK (((allowed_seats >= 1) AND (allowed_seats <= 50)))`
  - `guests_checked_in_count_check`: `CHECK (((checked_in_count IS NULL) OR ((checked_in_count >= 0) AND (checked_in_count <= 60))))`
  - `guests_code_check`: `CHECK ((code ~ '^[A-Z0-9]{4,16}$'::text))`
  - `guests_email_check`: `CHECK (((email IS NULL) OR (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)))`
  - `guests_group_name_check`: `CHECK (((group_name IS NULL) OR (char_length(group_name) <= 120)))`
  - `guests_name_check`: `CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 200)))`
  - `guests_notes_len_chk`: `CHECK (((notes IS NULL) OR (char_length(notes) <= 2000)))`
  - `guests_phone_check`: `CHECK (((phone IS NULL) OR (phone ~ '^[0-9+()\-\s.]{5,30}$'::text)))`
  - `guests_seat_label_check`: `CHECK (((seat_label IS NULL) OR (char_length(seat_label) <= 40)))`
  - `guests_table_name_len_chk`: `CHECK (((table_name IS NULL) OR (char_length(table_name) <= 80)))`

**Indexes**

- `UNIQUE INDEX guests_code_key btree (code)`
- `UNIQUE INDEX guests_id_invitation_id_key btree (id, invitation_id)`
- `INDEX guests_invitation_idx btree (invitation_id, name)`
- `UNIQUE INDEX guests_pkey btree (id)`

**RLS policies**

- `guests: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `guests_audit AFTER INSERT OR DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION audit_row_change()`
- `guests_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.invitation_sections`

| #   | Column          | Type                       | Null | Default             | Generated / identity |
| --- | --------------- | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`            | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `invitation_id` | `uuid`                     | no   |                     |                      |
| 3   | `type`          | `text`                     | no   |                     |                      |
| 4   | `title`         | `text`                     | yes  |                     |                      |
| 5   | `sort_order`    | `integer`                  | no   | `0`                 |                      |
| 6   | `is_visible`    | `boolean`                  | no   | `true`              |                      |
| 7   | `content`       | `jsonb`                    | no   | `'{}'::jsonb`       |                      |
| 8   | `created_at`    | `timestamp with time zone` | no   | `now()`             |                      |
| 9   | `updated_at`    | `timestamp with time zone` | no   | `now()`             |                      |

**Keys & constraints**

- PK `invitation_sections_pkey`: `PRIMARY KEY (id)`
- FK `invitation_sections_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- UNIQUE `invitation_sections_id_invitation_id_key`: `UNIQUE (id, invitation_id)`
- CHECK constraints (3):
  - `invitation_sections_content_check`: `CHECK ((jsonb_typeof(content) = 'object'::text))`
  - `invitation_sections_sort_order_check`: `CHECK ((sort_order >= 0))`
  - `invitation_sections_type_check`: `CHECK ((type ~ '^[a-z][a-z0-9_]{1,40}$'::text))`

**Indexes**

- `UNIQUE INDEX invitation_sections_id_invitation_id_key btree (id, invitation_id)`
- `INDEX invitation_sections_order_idx btree (invitation_id, sort_order)`
- `UNIQUE INDEX invitation_sections_pkey btree (id)`

**RLS policies**

- `invitation_sections: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `invitation_sections: public read visible` - SELECT to `anon,authenticated`; USING `(is_visible AND is_invitation_public(invitation_id))`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `invitation_sections_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`
- `invitation_sections_sync_media AFTER INSERT OR UPDATE OF content FOR EACH ROW EXECUTE FUNCTION invitation_sections_sync_media()`

### `public.invitations`

| #   | Column                 | Type                       | Null | Default                           | Generated / identity |
| --- | ---------------------- | -------------------------- | ---- | --------------------------------- | -------------------- |
| 1   | `id`                   | `uuid`                     | no   | `gen_random_uuid()`               |                      |
| 2   | `slug`                 | `text`                     | no   |                                   |                      |
| 3   | `title`                | `text`                     | no   |                                   |                      |
| 4   | `category_id`          | `uuid`                     | yes  |                                   |                      |
| 5   | `template_id`          | `uuid`                     | yes  |                                   |                      |
| 6   | `status`               | `invitation_status`        | no   | `'draft'::invitation_status`      |                      |
| 7   | `visibility`           | `invitation_visibility`    | no   | `'public'::invitation_visibility` |                      |
| 8   | `owner_id`             | `uuid`                     | yes  |                                   |                      |
| 9   | `published_at`         | `timestamp with time zone` | yes  |                                   |                      |
| 10  | `archived_at`          | `timestamp with time zone` | yes  |                                   |                      |
| 11  | `deleted_at`           | `timestamp with time zone` | yes  |                                   |                      |
| 12  | `created_at`           | `timestamp with time zone` | no   | `now()`                           |                      |
| 13  | `updated_at`           | `timestamp with time zone` | no   | `now()`                           |                      |
| 14  | `guest_data_purged_at` | `timestamp with time zone` | yes  |                                   |                      |

**Keys & constraints**

- PK `invitations_pkey`: `PRIMARY KEY (id)`
- FK `invitations_category_id_fkey`: `FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE RESTRICT` (on delete: **RESTRICT**)
- FK `invitations_owner_id_fkey`: `FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- FK `invitations_template_id_fkey`: `FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- UNIQUE `invitations_slug_key`: `UNIQUE (slug)`
- CHECK constraints (4):
  - `invitations_archived_at_chk`: `CHECK (((status <> 'archived'::invitation_status) OR (archived_at IS NOT NULL)))`
  - `invitations_published_at_chk`: `CHECK (((status <> 'published'::invitation_status) OR (published_at IS NOT NULL)))`
  - `invitations_slug_check`: `CHECK (((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND ((char_length(slug) >= 3) AND (char_length(slug) <= 80))))`
  - `invitations_title_check`: `CHECK (((char_length(btrim(title)) >= 1) AND (char_length(btrim(title)) <= 160)))`

**Indexes**

- `INDEX invitations_category_idx btree (category_id)`
- `INDEX invitations_deleted_idx btree (deleted_at)`
- `INDEX invitations_owner_idx btree (owner_id)`
- `UNIQUE INDEX invitations_pkey btree (id)`
- `UNIQUE INDEX invitations_slug_key btree (slug)`
- `INDEX invitations_status_idx btree (status) WHERE (deleted_at IS NULL)`
- `INDEX invitations_template_idx btree (template_id)`

**RLS policies**

- `invitations: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `invitations: public read published public` - SELECT to `anon,authenticated`; USING `((status = 'published'::invitation_status) AND (visibility = 'public'::invitation_visibility) AND (deleted_at IS NULL))`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `invitations_audit AFTER INSERT OR DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION audit_row_change()`
- `invitations_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`
- `invitations_status_timestamps BEFORE INSERT OR UPDATE OF status FOR EACH ROW EXECUTE FUNCTION invitations_status_timestamps()`

### `public.media_files`

| #   | Column             | Type                       | Null | Default             | Generated / identity |
| --- | ------------------ | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`               | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `kind`             | `media_kind`               | no   |                     |                      |
| 3   | `storage_bucket`   | `text`                     | no   | `'media'::text`     |                      |
| 4   | `storage_key`      | `text`                     | yes  |                     |                      |
| 5   | `embed_url`        | `text`                     | yes  |                     |                      |
| 6   | `mime_type`        | `text`                     | yes  |                     |                      |
| 7   | `size_bytes`       | `bigint`                   | yes  |                     |                      |
| 8   | `width`            | `integer`                  | yes  |                     |                      |
| 9   | `height`           | `integer`                  | yes  |                     |                      |
| 10  | `duration_seconds` | `numeric(10,2)`            | yes  |                     |                      |
| 11  | `variants`         | `jsonb`                    | no   | `'{}'::jsonb`       |                      |
| 12  | `caption`          | `text`                     | yes  |                     |                      |
| 13  | `alt_text`         | `text`                     | yes  |                     |                      |
| 14  | `uploader_id`      | `uuid`                     | yes  |                     |                      |
| 15  | `created_at`       | `timestamp with time zone` | no   | `now()`             |                      |
| 16  | `updated_at`       | `timestamp with time zone` | no   | `now()`             |                      |
| 17  | `original_name`    | `text`                     | yes  |                     |                      |

**Keys & constraints**

- PK `media_files_pkey`: `PRIMARY KEY (id)`
- FK `media_files_uploader_id_fkey`: `FOREIGN KEY (uploader_id) REFERENCES profiles(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- UNIQUE `media_files_storage_bucket_storage_key_key`: `UNIQUE (storage_bucket, storage_key)`
- CHECK constraints (10):
  - `media_files_alt_text_check`: `CHECK (((alt_text IS NULL) OR (char_length(alt_text) <= 300)))`
  - `media_files_caption_check`: `CHECK (((caption IS NULL) OR (char_length(caption) <= 500)))`
  - `media_files_duration_seconds_check`: `CHECK (((duration_seconds IS NULL) OR (duration_seconds >= (0)::numeric)))`
  - `media_files_embed_url_check`: `CHECK (((embed_url IS NULL) OR (embed_url ~* '^https://'::text)))`
  - `media_files_height_check`: `CHECK (((height IS NULL) OR (height > 0)))`
  - `media_files_original_name_check`: `CHECK (((original_name IS NULL) OR (char_length(original_name) <= 255)))`
  - `media_files_size_bytes_check`: `CHECK (((size_bytes IS NULL) OR ((size_bytes >= 0) AND (size_bytes <= 52428800))))`
  - `media_files_source_chk`: `CHECK ((((kind = 'embed'::media_kind) AND (embed_url IS NOT NULL)) OR ((kind <> 'embed'::media_kind) AND (storage_key IS NOT NULL))))`
  - `media_files_variants_check`: `CHECK ((jsonb_typeof(variants) = 'object'::text))`
  - `media_files_width_check`: `CHECK (((width IS NULL) OR (width > 0)))`

**Indexes**

- `INDEX media_files_kind_idx btree (kind, created_at DESC)`
- `UNIQUE INDEX media_files_pkey btree (id)`
- `UNIQUE INDEX media_files_storage_bucket_storage_key_key btree (storage_bucket, storage_key)`

**RLS policies**

- `media_files: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `media_files: public read when used by published invitation` - SELECT to `anon,authenticated`; USING `is_media_public(id)`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `media_files_audit AFTER INSERT OR DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION audit_media_change()`
- `media_files_guard_delete BEFORE DELETE FOR EACH ROW EXECUTE FUNCTION guard_media_delete()`
- `media_files_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.media_usages`

| #   | Column             | Type                       | Null | Default             | Generated / identity |
| --- | ------------------ | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`               | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `media_id`         | `uuid`                     | no   |                     |                      |
| 3   | `invitation_id`    | `uuid`                     | no   |                     |                      |
| 4   | `section_id`       | `uuid`                     | yes  |                     |                      |
| 5   | `role`             | `text`                     | no   |                     |                      |
| 6   | `sort_order`       | `integer`                  | no   | `0`                 |                      |
| 7   | `crop`             | `jsonb`                    | yes  |                     |                      |
| 8   | `focal_point`      | `jsonb`                    | yes  |                     |                      |
| 9   | `caption_override` | `text`                     | yes  |                     |                      |
| 10  | `created_at`       | `timestamp with time zone` | no   | `now()`             |                      |

**Keys & constraints**

- PK `media_usages_pkey`: `PRIMARY KEY (id)`
- FK `media_usages_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- FK `media_usages_media_id_fkey`: `FOREIGN KEY (media_id) REFERENCES media_files(id) ON DELETE RESTRICT` (on delete: **RESTRICT**)
- FK `media_usages_section_id_invitation_id_fkey`: `FOREIGN KEY (section_id, invitation_id) REFERENCES invitation_sections(id, invitation_id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (4):
  - `media_usages_crop_check`: `CHECK (((crop IS NULL) OR (jsonb_typeof(crop) = 'object'::text)))`
  - `media_usages_focal_point_check`: `CHECK (((focal_point IS NULL) OR (jsonb_typeof(focal_point) = 'object'::text)))`
  - `media_usages_role_check`: `CHECK ((role = ANY (ARRAY['cover'::text, 'hero'::text, 'gallery'::text, 'video'::text, 'music'::text, 'background'::text, 'og_image'::text, 'program'::text, 'profile'::text, 'logo'::text, 'other'::text])))`
  - `media_usages_sort_order_check`: `CHECK ((sort_order >= 0))`

**Indexes**

- `INDEX media_usages_invitation_idx btree (invitation_id, role, sort_order)`
- `INDEX media_usages_media_idx btree (media_id)`
- `UNIQUE INDEX media_usages_pkey btree (id)`
- `INDEX media_usages_section_idx btree (section_id)`

**RLS policies**

- `media_usages: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `media_usages: public read` - SELECT to `anon,authenticated`; USING `is_invitation_public(invitation_id)`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- _(none)_

### `public.notifications`

| #   | Column          | Type                       | Null | Default             | Generated / identity |
| --- | --------------- | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`            | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `recipient_id`  | `uuid`                     | yes  |                     |                      |
| 3   | `invitation_id` | `uuid`                     | yes  |                     |                      |
| 4   | `type`          | `text`                     | no   |                     |                      |
| 5   | `title`         | `text`                     | no   |                     |                      |
| 6   | `body`          | `text`                     | yes  |                     |                      |
| 7   | `payload`       | `jsonb`                    | no   | `'{}'::jsonb`       |                      |
| 8   | `read_at`       | `timestamp with time zone` | yes  |                     |                      |
| 9   | `created_at`    | `timestamp with time zone` | no   | `now()`             |                      |

**Keys & constraints**

- PK `notifications_pkey`: `PRIMARY KEY (id)`
- FK `notifications_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- FK `notifications_recipient_id_fkey`: `FOREIGN KEY (recipient_id) REFERENCES profiles(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (2):
  - `notifications_payload_check`: `CHECK ((jsonb_typeof(payload) = 'object'::text))`
  - `notifications_type_check`: `CHECK ((type ~ '^[a-z][a-z0-9_.]{1,60}$'::text))`

**Indexes**

- `INDEX notifications_invitation_idx btree (invitation_id)`
- `UNIQUE INDEX notifications_pkey btree (id)`
- `INDEX notifications_unread_idx btree (recipient_id, created_at DESC) WHERE (read_at IS NULL)`

**RLS policies**

- `notifications: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- _(none)_

### `public.profiles`

| #   | Column         | Type                       | Null | Default              | Generated / identity |
| --- | -------------- | -------------------------- | ---- | -------------------- | -------------------- |
| 1   | `id`           | `uuid`                     | no   |                      |                      |
| 2   | `email`        | `text`                     | no   |                      |                      |
| 3   | `display_name` | `text`                     | yes  |                      |                      |
| 4   | `role`         | `app_role`                 | no   | `'viewer'::app_role` |                      |
| 5   | `status`       | `text`                     | no   | `'active'::text`     |                      |
| 6   | `created_at`   | `timestamp with time zone` | no   | `now()`              |                      |
| 7   | `updated_at`   | `timestamp with time zone` | no   | `now()`              |                      |

**Keys & constraints**

- PK `profiles_pkey`: `PRIMARY KEY (id)`
- FK `profiles_id_fkey`: `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (1):
  - `profiles_status_check`: `CHECK ((status = ANY (ARRAY['active'::text, 'disabled'::text])))`

**Indexes**

- `UNIQUE INDEX profiles_email_key btree (lower(email))`
- `UNIQUE INDEX profiles_pkey btree (id)`

**RLS policies**

- `profiles: admin can update` - UPDATE to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `profiles: self or admin can read` - SELECT to `authenticated`; USING `((id = auth.uid()) OR is_admin())`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | SELECT, UPDATE                                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `profiles_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.program_items`

| #   | Column           | Type                       | Null | Default             | Generated / identity |
| --- | ---------------- | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`             | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `invitation_id`  | `uuid`                     | no   |                     |                      |
| 3   | `starts_at`      | `timestamp with time zone` | yes  |                     |                      |
| 4   | `time_label`     | `text`                     | yes  |                     |                      |
| 5   | `title`          | `text`                     | no   |                     |                      |
| 6   | `description`    | `text`                     | yes  |                     |                      |
| 7   | `location`       | `text`                     | yes  |                     |                      |
| 8   | `image_media_id` | `uuid`                     | yes  |                     |                      |
| 9   | `sort_order`     | `integer`                  | no   | `0`                 |                      |
| 10  | `created_at`     | `timestamp with time zone` | no   | `now()`             |                      |
| 11  | `updated_at`     | `timestamp with time zone` | no   | `now()`             |                      |
| 12  | `image_url`      | `text`                     | yes  |                     |                      |

**Keys & constraints**

- PK `program_items_pkey`: `PRIMARY KEY (id)`
- FK `program_items_image_media_id_fkey`: `FOREIGN KEY (image_media_id) REFERENCES media_files(id) ON DELETE RESTRICT` (on delete: **RESTRICT**)
- FK `program_items_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (5):
  - `program_items_description_check`: `CHECK (((description IS NULL) OR (char_length(description) <= 2000)))`
  - `program_items_image_url_check`: `CHECK (((image_url IS NULL) OR (image_url ~* '^https?://'::text)))`
  - `program_items_sort_order_check`: `CHECK ((sort_order >= 0))`
  - `program_items_time_label_check`: `CHECK (((time_label IS NULL) OR (char_length(time_label) <= 40)))`
  - `program_items_title_check`: `CHECK (((char_length(btrim(title)) >= 1) AND (char_length(btrim(title)) <= 160)))`

**Indexes**

- `INDEX program_items_media_idx btree (image_media_id)`
- `INDEX program_items_order_idx btree (invitation_id, sort_order)`
- `UNIQUE INDEX program_items_pkey btree (id)`

**RLS policies**

- `program_items: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `program_items: public read` - SELECT to `anon,authenticated`; USING `is_invitation_public(invitation_id)`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `program_items_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.rsvp_rate_events`

| #   | Column       | Type                       | Null | Default | Generated / identity |
| --- | ------------ | -------------------------- | ---- | ------- | -------------------- |
| 1   | `id`         | `bigint`                   | no   |         | IDENTITY ALWAYS      |
| 2   | `bucket`     | `text`                     | no   |         |                      |
| 3   | `created_at` | `timestamp with time zone` | no   | `now()` |                      |

**Keys & constraints**

- PK `rsvp_rate_events_pkey`: `PRIMARY KEY (id)`
- CHECK constraints (1):
  - `rsvp_rate_events_bucket_check`: `CHECK ((char_length(bucket) <= 200))`

**Indexes**

- `INDEX rsvp_rate_events_bucket_idx btree (bucket, created_at)`
- `UNIQUE INDEX rsvp_rate_events_pkey btree (id)`

**RLS policies**

- _(none - RLS enabled with no policies: only `service_role`, which bypasses RLS, can access rows)_

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | _none_                                                        |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- _(none)_

### `public.rsvp_responses`

| #   | Column             | Type                       | Null | Default                | Generated / identity                                                                                                  |
| --- | ------------------ | -------------------------- | ---- | ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1   | `id`               | `uuid`                     | no   | `gen_random_uuid()`    |                                                                                                                       |
| 2   | `invitation_id`    | `uuid`                     | no   |                        |                                                                                                                       |
| 3   | `guest_id`         | `uuid`                     | yes  |                        |                                                                                                                       |
| 4   | `respondent_name`  | `text`                     | no   |                        |                                                                                                                       |
| 5   | `respondent_email` | `text`                     | yes  |                        |                                                                                                                       |
| 6   | `respondent_phone` | `text`                     | yes  |                        |                                                                                                                       |
| 7   | `attendance`       | `rsvp_attendance`          | no   |                        |                                                                                                                       |
| 8   | `attendee_count`   | `integer`                  | no   | `1`                    |                                                                                                                       |
| 9   | `companions`       | `jsonb`                    | no   | `'[]'::jsonb`          |                                                                                                                       |
| 10  | `meal`             | `text`                     | yes  |                        |                                                                                                                       |
| 11  | `dietary`          | `text`                     | yes  |                        |                                                                                                                       |
| 12  | `requests`         | `text`                     | yes  |                        |                                                                                                                       |
| 13  | `message`          | `text`                     | yes  |                        |                                                                                                                       |
| 14  | `answers`          | `jsonb`                    | no   | `'{}'::jsonb`          |                                                                                                                       |
| 15  | `ip_hash`          | `text`                     | yes  |                        |                                                                                                                       |
| 16  | `source`           | `rsvp_source`              | no   | `'guest'::rsvp_source` |                                                                                                                       |
| 17  | `submitted_at`     | `timestamp with time zone` | no   | `now()`                |                                                                                                                       |
| 18  | `created_at`       | `timestamp with time zone` | no   | `now()`                |                                                                                                                       |
| 19  | `updated_at`       | `timestamp with time zone` | no   | `now()`                |                                                                                                                       |
| 20  | `deleted_at`       | `timestamp with time zone` | yes  |                        |                                                                                                                       |
| 21  | `is_test`          | `boolean`                  | no   | `false`                |                                                                                                                       |
| 22  | `device_hash`      | `text`                     | yes  |                        |                                                                                                                       |
| 23  | `consent_at`       | `timestamp with time zone` | yes  |                        |                                                                                                                       |
| 24  | `email_norm`       | `text`                     | yes  |                        | STORED: `lower(btrim(respondent_email))`                                                                              |
| 25  | `phone_norm`       | `text`                     | yes  |                        | STORED: `NULLIF(regexp_replace(COALESCE(respondent_phone, ''::text), '[^0-9]'::text, ''::text, 'g'::text), ''::text)` |

**Keys & constraints**

- PK `rsvp_responses_pkey`: `PRIMARY KEY (id)`
- FK `rsvp_responses_guest_id_invitation_id_fkey`: `FOREIGN KEY (guest_id, invitation_id) REFERENCES guests(id, invitation_id) ON DELETE SET NULL (guest_id)` (on delete: **SET NULL**)
- FK `rsvp_responses_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (12):
  - `rsvp_accept_count_chk`: `CHECK (((attendance <> 'accept'::rsvp_attendance) OR (attendee_count >= 1)))`
  - `rsvp_decline_count_chk`: `CHECK (((attendance <> 'decline'::rsvp_attendance) OR (attendee_count = 0)))`
  - `rsvp_responses_answers_check`: `CHECK ((jsonb_typeof(answers) = 'object'::text))`
  - `rsvp_responses_attendee_count_check`: `CHECK (((attendee_count >= 0) AND (attendee_count <= 50)))`
  - `rsvp_responses_companions_check`: `CHECK ((jsonb_typeof(companions) = 'array'::text))`
  - `rsvp_responses_device_hash_check`: `CHECK (((device_hash IS NULL) OR (device_hash ~ '^[0-9a-f]{64}$'::text)))`
  - `rsvp_responses_message_check`: `CHECK (((message IS NULL) OR (char_length(message) <= 2000)))`
  - `rsvp_responses_phone_chk`: `CHECK (((respondent_phone IS NULL) OR (respondent_phone ~ '^[0-9+()\-\s.]{5,30}$'::text)))`
  - `rsvp_responses_requests_check`: `CHECK (((requests IS NULL) OR (char_length(requests) <= 2000)))`
  - `rsvp_responses_respondent_email_check`: `CHECK (((respondent_email IS NULL) OR (respondent_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)))`
  - `rsvp_responses_respondent_name_check`: `CHECK (((char_length(btrim(respondent_name)) >= 1) AND (char_length(btrim(respondent_name)) <= 200)))`
  - `rsvp_responses_text_len_chk`: `CHECK (((char_length(COALESCE(meal, ''::text)) <= 200) AND (char_length(COALESCE(dietary, ''::text)) <= 500)))`

**Indexes**

- `INDEX rsvp_responses_dedupe_device_idx btree (invitation_id, device_hash) WHERE (deleted_at IS NULL)`
- `INDEX rsvp_responses_dedupe_email_idx btree (invitation_id, email_norm) WHERE (deleted_at IS NULL)`
- `INDEX rsvp_responses_dedupe_phone_idx btree (invitation_id, phone_norm) WHERE (deleted_at IS NULL)`
- `INDEX rsvp_responses_invitation_idx btree (invitation_id, submitted_at DESC)`
- `UNIQUE INDEX rsvp_responses_one_active_per_guest btree (guest_id) WHERE ((guest_id IS NOT NULL) AND (deleted_at IS NULL) AND (NOT is_test))`
- `UNIQUE INDEX rsvp_responses_pkey btree (id)`

**RLS policies**

- `rsvp_responses: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `rsvp_responses_audit AFTER INSERT OR DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION audit_row_change()`
- `rsvp_responses_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.rsvp_settings`

| #   | Column                     | Type                       | Null | Default                                 | Generated / identity |
| --- | -------------------------- | -------------------------- | ---- | --------------------------------------- | -------------------- |
| 1   | `invitation_id`            | `uuid`                     | no   |                                         |                      |
| 2   | `enabled`                  | `boolean`                  | no   | `true`                                  |                      |
| 3   | `deadline`                 | `timestamp with time zone` | yes  |                                         |                      |
| 4   | `max_per_guest`            | `integer`                  | no   | `1`                                     |                      |
| 5   | `allow_plus_one`           | `boolean`                  | no   | `false`                                 |                      |
| 6   | `attendance_options`       | `rsvp_attendance[]`        | no   | `'{accept,decline}'::rsvp_attendance[]` |                      |
| 7   | `require_guest_code`       | `boolean`                  | no   | `false`                                 |                      |
| 8   | `custom_questions`         | `jsonb`                    | no   | `'[]'::jsonb`                           |                      |
| 9   | `meal_options`             | `text[]`                   | no   | `'{}'::text[]`                          |                      |
| 10  | `collect_email`            | `boolean`                  | no   | `false`                                 |                      |
| 11  | `collect_phone`            | `boolean`                  | no   | `false`                                 |                      |
| 12  | `collect_meal`             | `boolean`                  | no   | `false`                                 |                      |
| 13  | `collect_dietary`          | `boolean`                  | no   | `false`                                 |                      |
| 14  | `collect_requests`         | `boolean`                  | no   | `false`                                 |                      |
| 15  | `collect_message`          | `boolean`                  | no   | `true`                                  |                      |
| 16  | `created_at`               | `timestamp with time zone` | no   | `now()`                                 |                      |
| 17  | `updated_at`               | `timestamp with time zone` | no   | `now()`                                 |                      |
| 18  | `privacy_notice`           | `text`                     | yes  |                                         |                      |
| 19  | `confirmation_message`     | `text`                     | yes  |                                         |                      |
| 20  | `email_guest_confirmation` | `boolean`                  | no   | `false`                                 |                      |

**Keys & constraints**

- PK `rsvp_settings_pkey`: `PRIMARY KEY (invitation_id)`
- FK `rsvp_settings_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (5):
  - `rsvp_settings_attendance_options_check`: `CHECK ((cardinality(attendance_options) >= 1))`
  - `rsvp_settings_confirmation_message_check`: `CHECK (((confirmation_message IS NULL) OR (char_length(confirmation_message) <= 1000)))`
  - `rsvp_settings_custom_questions_check`: `CHECK ((jsonb_typeof(custom_questions) = 'array'::text))`
  - `rsvp_settings_max_per_guest_check`: `CHECK (((max_per_guest >= 1) AND (max_per_guest <= 50)))`
  - `rsvp_settings_privacy_notice_check`: `CHECK (((privacy_notice IS NULL) OR (char_length(privacy_notice) <= 2000)))`

**Indexes**

- `UNIQUE INDEX rsvp_settings_pkey btree (invitation_id)`

**RLS policies**

- `rsvp_settings: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `rsvp_settings: public read` - SELECT to `anon,authenticated`; USING `is_invitation_public(invitation_id)`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `rsvp_settings_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.section_snippets`

| #   | Column       | Type                       | Null | Default             | Generated / identity |
| --- | ------------ | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`         | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `name`       | `text`                     | no   |                     |                      |
| 3   | `type`       | `text`                     | no   |                     |                      |
| 4   | `title`      | `text`                     | yes  |                     |                      |
| 5   | `content`    | `jsonb`                    | no   | `'{}'::jsonb`       |                      |
| 6   | `created_by` | `uuid`                     | yes  |                     |                      |
| 7   | `created_at` | `timestamp with time zone` | no   | `now()`             |                      |
| 8   | `updated_at` | `timestamp with time zone` | no   | `now()`             |                      |

**Keys & constraints**

- PK `section_snippets_pkey`: `PRIMARY KEY (id)`
- FK `section_snippets_created_by_fkey`: `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- CHECK constraints (4):
  - `section_snippets_content_check`: `CHECK ((jsonb_typeof(content) = 'object'::text))`
  - `section_snippets_name_check`: `CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 120)))`
  - `section_snippets_title_check`: `CHECK (((title IS NULL) OR (char_length(title) <= 200)))`
  - `section_snippets_type_check`: `CHECK ((type ~ '^[a-z][a-z0-9_]{1,40}$'::text))`

**Indexes**

- `UNIQUE INDEX section_snippets_pkey btree (id)`
- `INDEX section_snippets_type_idx btree (type, created_at DESC)`

**RLS policies**

- `section_snippets: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `section_snippets_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.site_rebuild_requests`

| #   | Column         | Type                       | Null | Default | Generated / identity |
| --- | -------------- | -------------------------- | ---- | ------- | -------------------- |
| 1   | `id`           | `bigint`                   | no   |         | IDENTITY ALWAYS      |
| 2   | `requested_at` | `timestamp with time zone` | no   | `now()` |                      |
| 3   | `requested_by` | `uuid`                     | yes  |         |                      |
| 4   | `slug`         | `text`                     | yes  |         |                      |
| 5   | `reason`       | `text`                     | yes  |         |                      |
| 6   | `outcome`      | `text`                     | no   |         |                      |
| 7   | `detail`       | `text`                     | yes  |         |                      |

**Keys & constraints**

- PK `site_rebuild_requests_pkey`: `PRIMARY KEY (id)`
- FK `site_rebuild_requests_requested_by_fkey`: `FOREIGN KEY (requested_by) REFERENCES auth.users(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- CHECK constraints (4):
  - `site_rebuild_requests_detail_check`: `CHECK (((detail IS NULL) OR (char_length(detail) <= 500)))`
  - `site_rebuild_requests_outcome_check`: `CHECK ((outcome = ANY (ARRAY['dispatched'::text, 'debounced'::text, 'not_configured'::text, 'failed'::text])))`
  - `site_rebuild_requests_reason_check`: `CHECK (((reason IS NULL) OR (char_length(reason) <= 60)))`
  - `site_rebuild_requests_slug_check`: `CHECK (((slug IS NULL) OR (char_length(slug) <= 100)))`

**Indexes**

- `UNIQUE INDEX site_rebuild_requests_pkey btree (id)`
- `INDEX site_rebuild_requests_time_idx btree (requested_at DESC)`

**RLS policies**

- `site_rebuild_requests: admin read` - SELECT to `authenticated`; USING `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | SELECT                                                        |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- _(none)_

### `public.templates`

| #   | Column              | Type                       | Null | Default             | Generated / identity |
| --- | ------------------- | -------------------------- | ---- | ------------------- | -------------------- |
| 1   | `id`                | `uuid`                     | no   | `gen_random_uuid()` |                      |
| 2   | `name`              | `text`                     | no   |                     |                      |
| 3   | `slug`              | `text`                     | no   |                     |                      |
| 4   | `category_id`       | `uuid`                     | yes  |                     |                      |
| 5   | `description`       | `text`                     | yes  |                     |                      |
| 6   | `theme_json`        | `jsonb`                    | no   | `'{}'::jsonb`       |                      |
| 7   | `sections_json`     | `jsonb`                    | no   | `'[]'::jsonb`       |                      |
| 8   | `preview_image_url` | `text`                     | yes  |                     |                      |
| 9   | `tags`              | `text[]`                   | no   | `'{}'::text[]`      |                      |
| 10  | `is_system`         | `boolean`                  | no   | `false`             |                      |
| 11  | `is_active`         | `boolean`                  | no   | `true`              |                      |
| 12  | `sort_order`        | `integer`                  | no   | `0`                 |                      |
| 13  | `created_at`        | `timestamp with time zone` | no   | `now()`             |                      |
| 14  | `updated_at`        | `timestamp with time zone` | no   | `now()`             |                      |

**Keys & constraints**

- PK `templates_pkey`: `PRIMARY KEY (id)`
- FK `templates_category_id_fkey`: `FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE RESTRICT` (on delete: **RESTRICT**)
- UNIQUE `templates_name_key`: `UNIQUE (name)`
- UNIQUE `templates_slug_key`: `UNIQUE (slug)`
- CHECK constraints (4):
  - `templates_name_check`: `CHECK (((char_length(btrim(name)) >= 2) AND (char_length(btrim(name)) <= 80)))`
  - `templates_sections_json_check`: `CHECK ((jsonb_typeof(sections_json) = 'array'::text))`
  - `templates_slug_check`: `CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
  - `templates_theme_json_check`: `CHECK ((jsonb_typeof(theme_json) = 'object'::text))`

**Indexes**

- `INDEX templates_category_idx btree (category_id)`
- `UNIQUE INDEX templates_name_key btree (name)`
- `UNIQUE INDEX templates_pkey btree (id)`
- `UNIQUE INDEX templates_slug_key btree (slug)`

**RLS policies**

- `templates: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `templates_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.theme_settings`

| #   | Column                | Type                       | Null | Default                 | Generated / identity |
| --- | --------------------- | -------------------------- | ---- | ----------------------- | -------------------- |
| 1   | `invitation_id`       | `uuid`                     | no   |                         |                      |
| 2   | `palette`             | `jsonb`                    | no   | `'{}'::jsonb`           |                      |
| 3   | `font_pair_preset`    | `text`                     | no   | `'playfair-lato'::text` |                      |
| 4   | `advanced_typography` | `jsonb`                    | yes  |                         |                      |
| 5   | `background`          | `jsonb`                    | no   | `'{}'::jsonb`           |                      |
| 6   | `button_style`        | `text`                     | no   | `'pill'::text`          |                      |
| 7   | `animation_level`     | `text`                     | no   | `'subtle'::text`        |                      |
| 8   | `decorations`         | `jsonb`                    | no   | `'[]'::jsonb`           |                      |
| 9   | `created_at`          | `timestamp with time zone` | no   | `now()`                 |                      |
| 10  | `updated_at`          | `timestamp with time zone` | no   | `now()`                 |                      |
| 11  | `options`             | `jsonb`                    | no   | `'{}'::jsonb`           |                      |

**Keys & constraints**

- PK `theme_settings_pkey`: `PRIMARY KEY (invitation_id)`
- FK `theme_settings_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- CHECK constraints (8):
  - `theme_settings_advanced_typography_check`: `CHECK (((advanced_typography IS NULL) OR (jsonb_typeof(advanced_typography) = 'object'::text)))`
  - `theme_settings_animation_level_check`: `CHECK ((animation_level = ANY (ARRAY['none'::text, 'subtle'::text, 'lively'::text])))`
  - `theme_settings_background_check`: `CHECK ((jsonb_typeof(background) = 'object'::text))`
  - `theme_settings_button_style_check`: `CHECK ((button_style = ANY (ARRAY['solid'::text, 'outline'::text, 'pill'::text, 'soft'::text, 'ghost'::text])))`
  - `theme_settings_decorations_check`: `CHECK ((jsonb_typeof(decorations) = 'array'::text))`
  - `theme_settings_font_pair_preset_check`: `CHECK ((font_pair_preset ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
  - `theme_settings_options_check`: `CHECK ((jsonb_typeof(options) = 'object'::text))`
  - `theme_settings_palette_check`: `CHECK ((jsonb_typeof(palette) = 'object'::text))`

**Indexes**

- `UNIQUE INDEX theme_settings_pkey btree (invitation_id)`

**RLS policies**

- `theme_settings: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `theme_settings: public read` - SELECT to `anon,authenticated`; USING `is_invitation_public(invitation_id)`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | SELECT                                                        |
| `authenticated` | DELETE, INSERT, SELECT, UPDATE                                |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

**Triggers**

- `theme_settings_set_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at()`

### `public.wishes`

| #   | Column          | Type                       | Null | Default                  | Generated / identity |
| --- | --------------- | -------------------------- | ---- | ------------------------ | -------------------- |
| 1   | `id`            | `uuid`                     | no   | `gen_random_uuid()`      |                      |
| 2   | `invitation_id` | `uuid`                     | no   |                          |                      |
| 3   | `guest_id`      | `uuid`                     | yes  |                          |                      |
| 4   | `name`          | `text`                     | no   |                          |                      |
| 5   | `message`       | `text`                     | no   |                          |                      |
| 6   | `status`        | `wish_status`              | no   | `'pending'::wish_status` |                      |
| 7   | `ip_hash`       | `text`                     | yes  |                          |                      |
| 8   | `created_at`    | `timestamp with time zone` | no   | `now()`                  |                      |
| 9   | `moderated_at`  | `timestamp with time zone` | yes  |                          |                      |
| 10  | `moderated_by`  | `uuid`                     | yes  |                          |                      |

**Keys & constraints**

- PK `wishes_pkey`: `PRIMARY KEY (id)`
- FK `wishes_guest_id_invitation_id_fkey`: `FOREIGN KEY (guest_id, invitation_id) REFERENCES guests(id, invitation_id) ON DELETE SET NULL (guest_id)` (on delete: **SET NULL**)
- FK `wishes_invitation_id_fkey`: `FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE` (on delete: **CASCADE**)
- FK `wishes_moderated_by_fkey`: `FOREIGN KEY (moderated_by) REFERENCES auth.users(id) ON DELETE SET NULL` (on delete: **SET NULL**)
- CHECK constraints (3):
  - `wishes_ip_hash_check`: `CHECK (((ip_hash IS NULL) OR (ip_hash ~ '^[0-9a-f]{64}$'::text)))`
  - `wishes_message_check`: `CHECK (((char_length(btrim(message)) >= 1) AND (char_length(btrim(message)) <= 500)))`
  - `wishes_name_check`: `CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 80)))`

**Indexes**

- `INDEX wishes_invitation_idx btree (invitation_id, status, created_at DESC)`
- `UNIQUE INDEX wishes_pkey btree (id)`

**RLS policies**

- `wishes: admin all` - ALL to `authenticated`; USING `is_admin()`; WITH CHECK `is_admin()`
- `wishes: public read approved` - SELECT to `anon,authenticated`; USING `((status = 'approved'::wish_status) AND is_invitation_public(invitation_id))`

**Grants (table level)**

| Role            | Privileges                                                    |
| --------------- | ------------------------------------------------------------- |
| `anon`          | _none_                                                        |
| `authenticated` | DELETE, SELECT, UPDATE                                        |
| `service_role`  | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |

- Column-level: `anon` has SELECT on (created_at, id, invitation_id, message, name, status) only

**Triggers**

- `wishes_audit AFTER DELETE OR UPDATE FOR EACH ROW EXECUTE FUNCTION audit_row_change()`
- `wishes_moderation_stamp BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION wishes_moderation_stamp()`

---

## 5. Storage

### 5.1 Buckets (from `storage.buckets`)

| id / name | public                                                      | file_size_limit          | allowed_mime_types                                                                                                                                                    |
| --------- | ----------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `media`   | **true** (objects served via public URLs without a session) | `52428800` bytes (50 MB) | `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`, `video/mp4`, `video/webm`, `video/quicktime`, `audio/mpeg`, `audio/mp4`, `audio/ogg`, `audio/wav` |

`media_files.size_bytes` has a matching check (`<= 52428800`). Embeds (`kind = 'embed'`) have no object, only
`embed_url` (must start with `https://`).

### 5.2 Policies on `storage.objects` (RLS enabled)

All four policies are `PERMISSIVE`, `TO authenticated`, and require `bucket_id = 'media' AND is_admin()`:

| Policy                                    | Command | USING                                                                                                                                                                                      | WITH CHECK                           |
| ----------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `media bucket: admin read`                | SELECT  | `bucket_id = 'media' AND is_admin()`                                                                                                                                                       | -                                    |
| `media bucket: admin insert`              | INSERT  | -                                                                                                                                                                                          | `bucket_id = 'media' AND is_admin()` |
| `media bucket: admin update`              | UPDATE  | `bucket_id = 'media' AND is_admin()`                                                                                                                                                       | `bucket_id = 'media' AND is_admin()` |
| `media bucket: admin delete unreferenced` | DELETE  | `bucket_id = 'media' AND is_admin()` AND no `media_files` row in the same bucket whose `storage_key = name`, or `variants->'thumb'->>'key' = name`, or `variants->'poster'->>'key' = name` | -                                    |

Consequences: listing/uploading/replacing/deleting through the Storage API needs an admin session; public
reads go through the public bucket URL (no policy needed). An object can only be deleted after its
`media_files` row is gone - and that row's deletion is itself blocked by `guard_media_delete` while any
non-deleted invitation uses it. The delete policy was replaced in `20261229000800` to also protect
thumbnail/poster variants (the local DB has the variant-aware version).

---

## 6. Functions

### 6.1 Summary of all 39 `public` functions

`Exec` columns come from `has_function_privilege(role, oid, 'EXECUTE')` on the local database.
All functions are owned by `postgres` and pin `search_path = ''` (every reference is schema-qualified).
Volatility: `i` immutable, `s` stable, `v` volatile.

| Function (identity arguments)                                                                                                                                                                                    | Returns                                                                                                                     | Security | Vol. | anon | authenticated | service_role |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------- | ---- | ---- | ------------- | ------------ |
| `audit_logs_immutable()`                                                                                                                                                                                         | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |
| `audit_media_change()`                                                                                                                                                                                           | trigger                                                                                                                     | DEFINER  | v    | no   | no            | yes*         |
| `audit_row_change()`                                                                                                                                                                                             | trigger                                                                                                                     | DEFINER  | v    | no   | no            | yes*         |
| `backup_remap_column(p_rows jsonb, p_col text, p_map jsonb, p_null_missing boolean)`                                                                                                                             | jsonb                                                                                                                       | INVOKER  | i    | no   | no            | yes          |
| `clear_test_rsvps(p_invitation_id uuid)`                                                                                                                                                                         | integer                                                                                                                     | DEFINER  | v    | no   | yes           | yes          |
| `dashboard_stats()`                                                                                                                                                                                              | jsonb                                                                                                                       | DEFINER  | s    | no   | yes           | yes          |
| `duplicate_invitation(src uuid, new_slug text)`                                                                                                                                                                  | uuid                                                                                                                        | DEFINER  | v    | no   | yes           | yes          |
| `erase_guest_data(p_guest_id uuid DEFAULT NULL, p_response_id uuid DEFAULT NULL)`                                                                                                                                | jsonb                                                                                                                       | DEFINER  | v    | no   | yes           | yes          |
| `generate_guest_code(p_length integer DEFAULT 8)`                                                                                                                                                                | text                                                                                                                        | INVOKER  | v    | no   | yes           | yes          |
| `get_invitation_for_guest_core(p_slug text, p_code text)`                                                                                                                                                        | jsonb                                                                                                                       | DEFINER  | s    | no   | no            | yes          |
| `guard_media_delete()`                                                                                                                                                                                           | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |
| `handle_new_user()`                                                                                                                                                                                              | trigger                                                                                                                     | DEFINER  | v    | no   | no            | yes*         |
| `invitation_sections_sync_media()`                                                                                                                                                                               | trigger                                                                                                                     | DEFINER  | v    | no   | no            | yes*         |
| `invitations_status_timestamps()`                                                                                                                                                                                | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |
| `is_admin()`                                                                                                                                                                                                     | boolean                                                                                                                     | DEFINER  | s    | yes  | yes           | yes          |
| `is_invitation_public(p_invitation_id uuid)`                                                                                                                                                                     | boolean                                                                                                                     | DEFINER  | s    | yes  | yes           | yes          |
| `is_media_public(p_media_id uuid)`                                                                                                                                                                               | boolean                                                                                                                     | DEFINER  | s    | yes  | yes           | yes          |
| `lookup_test_rsvp(p_invitation_id uuid, p_code text)`                                                                                                                                                            | jsonb                                                                                                                       | DEFINER  | s    | no   | yes           | yes          |
| `media_replace_file(p_media_id uuid, p_storage_key text, p_mime_type text, p_size_bytes bigint, p_width integer, p_height integer, p_duration numeric, p_variants jsonb, p_original_name text, p_url_map jsonb)` | integer                                                                                                                     | INVOKER  | v    | no   | yes           | yes          |
| `media_where_used(p_media_id uuid)`                                                                                                                                                                              | `TABLE(invitation_id uuid, title text, slug text, status invitation_status, deleted boolean, role text, section_type text)` | INVOKER  | s    | no   | yes           | yes          |
| `notify_new_rsvp()`                                                                                                                                                                                              | trigger                                                                                                                     | DEFINER  | v    | no   | no            | yes*         |
| `protect_system_categories()`                                                                                                                                                                                    | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |
| `purge_guest_pii(p_days integer, p_dry_run boolean DEFAULT true)`                                                                                                                                                | jsonb                                                                                                                       | DEFINER  | v    | no   | yes           | yes          |
| `refresh_section_media(p_section_id uuid)`                                                                                                                                                                       | void                                                                                                                        | DEFINER  | v    | no   | no            | yes          |
| `restore_backup(p_data jsonb, p_strategy text, p_dry_run boolean DEFAULT false)`                                                                                                                                 | jsonb                                                                                                                       | DEFINER  | v    | no   | yes           | yes          |
| `restore_backup_table(p_table text, p_rows jsonb, p_strategy text)`                                                                                                                                              | jsonb                                                                                                                       | DEFINER  | v    | no   | no            | yes          |
| `rsvp_clean_text(p text, p_max integer)`                                                                                                                                                                         | text                                                                                                                        | INVOKER  | i    | no   | yes           | yes          |
| `rsvp_lookup_core(p jsonb)`                                                                                                                                                                                      | jsonb                                                                                                                       | DEFINER  | s    | no   | no            | yes          |
| `rsvp_max_attendees(p_settings rsvp_settings, p_guest guests)`                                                                                                                                                   | integer                                                                                                                     | INVOKER  | i    | no   | yes           | yes          |
| `rsvp_rate_hit(p_bucket text, p_limit integer, p_window_seconds integer)`                                                                                                                                        | boolean                                                                                                                     | DEFINER  | v    | no   | no            | yes          |
| `rsvp_response_json(p_id uuid)`                                                                                                                                                                                  | jsonb                                                                                                                       | INVOKER  | s    | no   | no            | yes          |
| `rsvp_stats(p_invitation_id uuid DEFAULT NULL)`                                                                                                                                                                  | jsonb                                                                                                                       | DEFINER  | s    | no   | yes           | yes          |
| `rsvp_submit_core(p jsonb)`                                                                                                                                                                                      | jsonb                                                                                                                       | DEFINER  | v    | no   | no            | yes          |
| `save_invitation(p_id uuid, p_data jsonb)`                                                                                                                                                                       | timestamptz                                                                                                                 | INVOKER  | v    | no   | yes           | yes          |
| `set_updated_at()`                                                                                                                                                                                               | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |
| `submit_test_rsvp(p_invitation_id uuid, p jsonb)`                                                                                                                                                                | jsonb                                                                                                                       | DEFINER  | v    | no   | yes           | yes          |
| `validate_time_zone()`                                                                                                                                                                                           | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |
| `wish_submit_core(p jsonb)`                                                                                                                                                                                      | jsonb                                                                                                                       | DEFINER  | v    | no   | no            | yes          |
| `wishes_moderation_stamp()`                                                                                                                                                                                      | trigger                                                                                                                     | INVOKER  | v    | yes* | yes*          | yes*         |

\* Trigger functions cannot be called directly (Postgres rejects calling a `RETURNS trigger` function outside a
trigger), so these privileges are irrelevant in practice; PostgREST does not expose them.

> [!IMPORTANT]
> **Admin-gated functions.** Every function that starts with `if not public.is_admin() then raise ... 42501`
> (`save_invitation`, `duplicate_invitation`, `dashboard_stats`, `media_replace_file`, `submit_test_rsvp`,
> `lookup_test_rsvp`, `clear_test_rsvps`, `rsvp_stats`, `purge_guest_pii`, `erase_guest_data`, `restore_backup`)
> fails for `service_role` too, because a service-role request has no `auth.uid()` and therefore no admin
> profile. The `service_role` EXECUTE privilege on them is therefore harmless; they are effectively
> callable only by an active `super_admin`/`admin` user session.

### 6.2 Access helpers

**`is_admin()`** - `SQL STABLE SECURITY DEFINER`. Returns true when a `profiles` row exists with
`id = auth.uid()`, `role in ('super_admin','admin')` and `status = 'active'`. SECURITY DEFINER so that RLS
policies can call it without recursing through the `profiles` policies. Executable by all three API roles.

**`is_invitation_public(p_invitation_id uuid)`** - `SQL STABLE SECURITY DEFINER`. True when the invitation
exists with `status = 'published'`, `visibility = 'public'` and `deleted_at IS NULL` (the `visibility` condition
was added in `20261229001000`; private invitations are no longer readable by anon REST). Used by the public-read
policies of `event_details`, `theme_settings`, `rsvp_settings`, `invitation_sections`, `program_items`,
`media_usages` and `wishes`.

**`is_media_public(p_media_id uuid)`** - `SQL STABLE SECURITY DEFINER`. True when the media file is referenced
by a `media_usages` row or by `program_items.image_media_id` of an invitation that is published, public and not
deleted. Used by the `media_files` public-read policy.

### 6.3 Invitation builder

**`save_invitation(p_id uuid, p_data jsonb) returns timestamptz`** - `SECURITY INVOKER` (RLS still applies),
latest version from `20261229000900`. One call = one transaction; used by the wizard for create, explicit save
and autosave. Raises `42501` unless `is_admin()`, `22023` if `p_id` is null, `P0001` ("in the trash") if the
invitation exists with `deleted_at` set. Upserts `invitations` from `p_data.invitation`
(`slug`, `title`, `category_id`, `template_id`, `visibility` defaulting to `public`; `owner_id = auth.uid()` only on
insert; `status` is never changed here). Then, **only for keys present** in `p_data`: upserts `event_details`
(`event`, `time_zone` defaults to `Asia/Manila`), `theme_settings` (`theme`, column defaults coalesced) and
`rsvp_settings` (`rsvp`, including `privacy_notice` / `confirmation_message` trimmed to null and
`email_guest_confirmation`); for `sections` and `program` it deletes this invitation's rows whose id is not in the
payload and upserts the rest (missing ids get `gen_random_uuid()`, missing `sort_order` = array position). The
`ON CONFLICT (id) DO UPDATE ... WHERE invitation_id = p_id` guard means rows of **other** invitations can never be
modified. Program `image_media_id` is kept only if that media file exists. Returns the invitation's new
`updated_at` (used for optimistic concurrency in the UI).

**`duplicate_invitation(src uuid, new_slug text) returns uuid`** - `SECURITY DEFINER`, latest version from
`20261229000900`. Admin only (`42501`); source must exist and not be trashed (`P0002`); `new_slug` must match
`^[a-z0-9]+(-[a-z0-9]+)*$` and be 3-80 chars (`22023`). Creates a new **draft** invitation titled
`<title> (Copy)` (cut to 160 chars) owned by the caller, and copies `event_details` (incl. motif/contact),
`theme_settings` (incl. `options`), `rsvp_settings` (incl. privacy fields), every section (in `sort_order`,
`created_at` order), program items (incl. `image_media_id` and `image_url`) and media usage links: for each copied
section the auto-derived usages are deleted and the source section's usage rows are copied exactly (keeps
crop/focal); invitation-level usages (`section_id IS NULL`) are copied too. **Guests, RSVP responses and wishes are
never copied.** Writes an audit row (`action = 'duplicate'`, diff `{source_id, source_slug}`) and returns the new id.

**`dashboard_stats() returns jsonb`** - `STABLE SECURITY DEFINER`, admin only. Returns real counts over
non-deleted invitations: `invitations_total/published/draft/archived`, `invitations_trashed`,
`upcoming_events` (non-archived with `start_at >= now()`), `guests_total`, `guests_checked_in`,
`guests_pending` (guests without an active real response), `rsvp_total/accepted/declined/maybe`,
`attendees_confirmed` (sum of accepted `attendee_count`), `media_files`, `media_bytes`,
`notifications_unread` (unread, addressed to everyone or to the caller), `categories_total`,
`templates_total` (active), `generated_at`. RSVP figures exclude soft-deleted and `is_test` responses.

### 6.4 Media library

**`refresh_section_media(p_section_id uuid) returns void`** - `SECURITY DEFINER`; not executable by
`anon`/`authenticated`. Deletes all `media_usages` of the section, then (if the section still exists) re-creates
them from its `content`: every JSON object anywhere in the content (`jsonb_path_query(content,
'strict $.** ? (@.mediaId.type() == "string")')`) whose `mediaId` matches an existing `media_files.id` becomes a
usage row with `role` = the object's `role` if it is a valid usage role, else `other`; `sort_order` = discovery
order (0-based); `crop` = `{area: obj.crop, aspect: obj.aspect}` when `obj.crop` is an object; `focal_point` =
`obj.focal` when it is an object. Called by trigger `invitation_sections_sync_media` (AFTER INSERT OR UPDATE OF
content) through `invitation_sections_sync_media()`; also used once as a backfill in the migration.

**`media_where_used(p_media_id uuid) returns table(...)`** - `SQL STABLE SECURITY INVOKER` (RLS applies, so only
admins see rows). Lists every usage of a media file: `media_usages` rows joined to their invitation and optional
section (`role`, `section_type` = section type) plus `program_items` image references (reported with
`role = 'program'`, `section_type = 'program'`), including trashed invitations (`deleted` flag).

**`media_replace_file(p_media_id, p_storage_key, p_mime_type, p_size_bytes, p_width, p_height, p_duration,
p_variants, p_original_name, p_url_map) returns integer`** - `SECURITY INVOKER`, admin only. Locks the
`media_files` row (`FOR UPDATE`), rejects missing media (`P0002`) and embeds (`22023`), updates storage key and
file metadata (`variants` defaults to `{}`, `original_name` kept if null). Then, for each `old_url -> new_url`
pair in `p_url_map`, rewrites the JSON-encoded old URL to the new one inside the `content` of sections that use
this media (text replace on `content::text`), and updates `program_items.image_url` where it equals the old URL
for this media. Returns the number of section rows rewritten. All in one transaction; the `media_files_audit`
trigger logs a `replace` action because `storage_key` changed.

### 6.5 Guests and RSVP

**`generate_guest_code(p_length integer DEFAULT 8) returns text`** - `VOLATILE SECURITY INVOKER`. Builds a code of
`p_length` characters from the unambiguous alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (31 symbols, no 0/O, 1/I/L)
using `extensions.gen_random_bytes()` (byte mod 31). Default of `guests.code`; also used by `restore_backup` (copy).

**`rsvp_rate_hit(p_bucket text, p_limit integer, p_window_seconds integer) returns boolean`** -
`SECURITY DEFINER`, `service_role` only. Sliding-window limiter on `rsvp_rate_events`: takes a transaction-scoped
advisory lock on `hashtextextended(p_bucket, 42)`, deletes the bucket's events older than the window, counts the
remainder; if `count >= p_limit` returns **false** (nothing recorded), otherwise inserts one event and returns
**true**. With 2 % probability it also deletes all events older than one day (global cleanup).

**`rsvp_clean_text(p text, p_max integer) returns text`** - `SQL IMMUTABLE`. Removes control characters except
`\t`/`\n`/`\r`, cuts to `p_max` characters, trims, and turns empty strings into null.

**`rsvp_max_attendees(p_settings rsvp_settings, p_guest guests) returns integer`** - `SQL IMMUTABLE`. For a known
guest `allowed_seats + (plus_one_allowed ? 1 : 0)`; otherwise `max_per_guest (default 1) + (allow_plus_one ? 1 : 0)`.

**`rsvp_response_json(p_id uuid) returns jsonb`** - `SQL STABLE INVOKER`, not executable by `anon`/`authenticated`.
Returns the guest-visible fields of one response (`respondent_name/email/phone`, `attendance`, `attendee_count`,
`companions`, `meal`, `dietary`, `requests`, `message`, `answers`, `submitted_at`). Takes an id rather than a row
so PostgREST does not expose it as a computed column.

**`rsvp_lookup_core(p jsonb) returns jsonb`** - `STABLE SECURITY DEFINER`, `service_role` only (called by the
`submit-rsvp` Edge Function). Input `{slug | invitation_id, code?, device_hash?, is_test?}`. Finds a non-deleted
invitation by id or slug that is published (or any status when `is_test`); otherwise `{ok:false, error:'NOT_FOUND'}`.
With a `code` (upper-cased) it loads that guest of the invitation (`INVALID_CODE` if none) and the guest's latest
active response with the same `is_test` flag; without a code but with `device_hash` it loads the latest active
response of that device with `guest_id IS NULL`. Returns `{ok:true, guest: {name, allowed_seats,
plus_one_allowed, max_attendees} | null, response: rsvp_response_json | null}`. It never returns other guests.

**`rsvp_submit_core(p jsonb) returns jsonb`** - `VOLATILE SECURITY DEFINER`, `service_role` only; contains
**all** business rules for guest submissions (the Edge Function first validates the request, honeypot/fill time
and rate limits). Input `{slug | invitation_id, code?, device_hash?, ip_hash?, is_test?, name, email?, phone?,
attendance, attendee_count, companions[], meal?, dietary?, requests?, message?, answers{}, consent}`. Steps and
error codes (all returned as `{ok:false, error, field?}` rather than raised):

1. Invitation as in lookup (`NOT_FOUND`); settings missing or `enabled = false` -> `DISABLED`; past `deadline`
   (not for tests) -> `CLOSED`.
2. Guest code: unknown code -> `INVALID_CODE`; no code while `require_guest_code` or the invitation is
   `private` -> `CODE_REQUIRED`.
3. Respondent: name (cleaned, max 200) falls back to the guest's name, else `INVALID/name`; email/phone are
   dropped unless `collect_email` / `collect_phone`, then validated (`INVALID/email`, `INVALID/phone`).
4. Attendance must cast to `rsvp_attendance` and be in `attendance_options` (`INVALID/attendance`). Decline ->
   count 0; otherwise count (default 1) must be >= 1 (`INVALID/attendee_count`) and <= `rsvp_max_attendees`
   (`TOO_MANY`, with `max`); companions are cleaned (max 120 chars) and capped at `count - 1`.
5. Optional fields kept only if the matching `collect_*` flag is on; `meal` must be one of `meal_options` when
   that list is non-empty (`INVALID/meal`) and is dropped for declines.
6. Custom questions (`rsvp_settings.custom_questions`): answers cleaned (max 500); required questions must be
   answered unless declining; `choice` answers must be in `options`, `yes_no` answers must be `yes`/`no`
   (`INVALID/answers.<id>`). Only known question ids are stored.
7. `consent` must be true -> otherwise `CONSENT_REQUIRED`.
8. Duplicate handling under an advisory lock on (invitation, key, is_test), key = guest id, else normalised
   email, else phone digits (if >= 7 digits), else device hash, else a random key. An existing active response
   with the same `is_test` flag (for the guest, or `guest_id IS NULL` with the same `email_norm` / `phone_norm` /
   `device_hash`) is **updated** (`submitted_at`, `consent_at` reset, `source = 'guest'`); otherwise a new row is
   inserted.
9. For real (non-test) submissions a notification `rsvp.new` or `rsvp.updated` is inserted.

Success returns `{ok:true, response_id, updated, invitation_title, respondent_name, respondent_email,
attendance, attendee_count, email_guest_confirmation, admin_emails[]}` (`admin_emails` = emails of active
`super_admin`/`admin` profiles, used by the Edge Function for e-mail alerts).

**`submit_test_rsvp(p_invitation_id uuid, p jsonb) returns jsonb`** - `SECURITY DEFINER`, admin only. Wizard
"Test RSVP": calls `rsvp_submit_core(p - 'slug' - 'ip_hash' || {invitation_id, is_test: true})` and strips
`admin_emails` from the result. Same rules, but works on unpublished invitations, ignores the deadline, creates
no notification, and the row is flagged `is_test` (excluded from every statistic).

**`lookup_test_rsvp(p_invitation_id uuid, p_code text) returns jsonb`** - `STABLE SECURITY DEFINER`, admin only;
`rsvp_lookup_core({invitation_id, code, is_test: true})`.

**`clear_test_rsvps(p_invitation_id uuid) returns integer`** - `SECURITY DEFINER`, admin only. Hard-deletes all
`is_test` responses of the invitation and returns the number deleted.

**`rsvp_stats(p_invitation_id uuid DEFAULT NULL) returns jsonb`** - `STABLE SECURITY DEFINER`, admin only. Report
for one invitation or (null) all non-deleted invitations, excluding soft-deleted and test responses:
`guests_total`, `seats_invited`, `guests_responded`, `guests_pending`, `responses_total`, `responses_public`
(no guest), `accepted`, `declined`, `maybe`, `attendees_expected`, `attendees_maybe`, `checked_in_guests`,
`checked_in_people` (`coalesce(checked_in_count, allowed_seats)`), `meals` (label/count by attendee sum,
non-declines), `dietary` (top 50), `recent` (last 10 responses), `generated_at`.

### 6.6 Sharing and wishes

**`wish_submit_core(p jsonb) returns jsonb`** - `VOLATILE SECURITY DEFINER`, `service_role` only (Edge Function,
after rate limiting). Input `{slug, code?, name?, message, ip_hash?}`. Requires a published, non-deleted
invitation (`NOT_FOUND`) with a visible `wishes` section whose `content.allowSubmissions` is not false
(`DISABLED`). A code must match a guest (`INVALID_CODE`); private invitations require a code (`CODE_REQUIRED`).
Name (max 80, falls back to the guest name) and message (max 500) are cleaned (`INVALID/name`,
`INVALID/message`). Flood guard: `RATE_LIMITED` when the invitation already has 200 pending wishes. Inserts the
wish as `pending` plus a `wish.new` notification; returns `{ok:true, id, status:'pending'}`.

**`get_invitation_for_guest_core(p_slug text, p_code text) returns jsonb`** - `STABLE SECURITY DEFINER`,
`service_role` only. Serves a published, non-deleted invitation by slug (`NOT_FOUND`). For **private**
invitations a code is required (`CODE_REQUIRED`) and must belong to a guest of that invitation (`INVALID_CODE`);
public invitations need no code. Returns `{ok:true, guest:{name}|null, invitation:{id, slug, title, category_id,
template_id, status, visibility, published_at, deleted_at, event_details, theme_settings, rsvp_settings,
invitation_sections (visible only, by sort_order), program_items}, wishes: latest 100 approved}` - the same shape
as the public REST select used by the SPA renderer.

### 6.7 Privacy (RA 10173) helpers

**`purge_guest_pii(p_days integer, p_dry_run boolean DEFAULT true) returns jsonb`** - `VOLATILE SECURITY DEFINER`,
admin only; `p_days` must be 0-3650 (`22023`). Selects invitations whose event ended (`coalesce(end_at,
start_at)`) more than `p_days` ago and that still hold guest PII (a guest with email/phone or a name other than
`Removed guest`, a response not yet anonymised, or any wish). The dry run only reports. Otherwise, inside one
transaction with `app.privacy_redaction = on` (transaction-local): guests -> name `Removed guest`, email, phone,
notes, table_name, seat_label, group_name nulled; responses -> name `Removed guest`, contact fields, companions,
meal, dietary, requests, message, answers, ip_hash, device_hash cleared (attendance and counts are kept);
**wishes deleted**; audit rows of those invitations with `entity in ('guests','rsvp_responses','wishes')` get
summary `<Entity> record anonymised (retention purge)` and `diff = null`; `rsvp.*` / `wish.*` notifications are
blanked; `invitations.guest_data_purged_at = now()`. Then the flag is switched off and a `purge` audit row is
written. Returns `{dry_run, days, invitations:[{id,title,slug}], guests, responses, wishes}`.

**`erase_guest_data(p_guest_id uuid DEFAULT NULL, p_response_id uuid DEFAULT NULL) returns jsonb`** -
`VOLATILE SECURITY DEFINER`, admin only; exactly one argument must be given (`22023`). Guest mode: the guest must
exist (`P0002`); deletes the guest's wishes, all their RSVP responses and the guest row. Response mode: deletes
that one response. With `app.privacy_redaction = on` it redacts audit rows whose `entity_id` is one of the
deleted response ids or the guest id (summary `<Entity> record erased on request`, `diff = null`) and blanks
notifications whose `payload.rsvp_id` is a deleted response or whose `payload.guest_id` is the guest. Returns
`{guest_deleted, responses_deleted, wishes_deleted}`.

### 6.8 Backup and restore

**`backup_remap_column(p_rows jsonb, p_col text, p_map jsonb, p_null_missing boolean) returns jsonb`** -
`SQL IMMUTABLE`, not executable by `anon`/`authenticated`. For each row object in the array whose `p_col` is a
string: replaces it with `p_map[value]` if mapped; if unmapped and `p_null_missing`, sets it to JSON null;
otherwise leaves it. Order is preserved.

**`restore_backup_table(p_table text, p_rows jsonb, p_strategy text) returns jsonb`** - `SECURITY DEFINER`, not
executable by `anon`/`authenticated`. Inserts the rows of one `public` table: uses only columns present in the
backup that are insertable (not generated, not `GENERATED ALWAYS` identity, not dropped); the primary key must be
among them (`22023`). Fast path: one set-based `INSERT ... SELECT FROM jsonb_populate_recordset ... ON CONFLICT
(pk) DO NOTHING` (or `DO UPDATE SET` all non-PK columns for `overwrite`), counting inserts vs updates via
`xmax = 0`. If that fails, it falls back to row-by-row; rows failing with `unique_violation` (`duplicate`),
`foreign_key_violation` (`missing_parent`) or `raise_exception` (`rejected`, e.g. trigger-raised errors) are
skipped and reported with table, id, label, constraint and message; any other error aborts. Returns
`{rows, inserted, updated, skipped, conflicts[], ids[]}`.

**`restore_backup(p_data jsonb, p_strategy text, p_dry_run boolean DEFAULT false) returns jsonb`** -
`SECURITY DEFINER`, admin only (`42501`). Validates `p_strategy in ('skip','overwrite','copy')`,
`p_data.format = 'invitation-platform-backup'`, `version = '1'` and a `tables` object (all `22023`). Only these
tables are restored, in FK order: `event_categories`, `templates`, `section_snippets`, `media_files`,
`invitations`, `event_details`, `theme_settings`, `rsvp_settings`, `invitation_sections`, `program_items`,
`media_usages`, `guests`, `rsvp_responses`, `wishes`; any other key (e.g. `profiles`, `audit_logs`,
`notifications`, `rsvp_rate_events`) is reported in `ignored_tables`. Steps:

1. **User references** - values of `owner_id`, `created_by`, `uploaded_by`, `uploader_id`, `moderated_by` and of
   any column with an FK to `profiles` that do not exist in `profiles` are replaced by `auth.uid()`
   (`remapped_user_refs`).
2. **Catalog matching** - backup categories/templates/media files whose id does not exist here but that match
   an existing row by slug or (group, lower(name)) / slug or name / bucket + storage key are dropped from the
   restore set and references are remapped (`category_id`, `template_id`, `media_id`, `image_media_id`, and
   `mediaId` strings inside section content by text replacement); reported as `matched`.
3. **Copy strategy** - every backed-up invitation and child row gets a new uuid; children of invitations not in
   the backup are dropped; `guest_id` / `section_id` pointing outside the backup become null; invitations get slug
   `<slug cut to 60>-restored` (then `-2`, `-3` ... until unique), title `<title cut to 149> (restored)`,
   status `draft`, `published_at`/`archived_at` null (other columns such as `deleted_at` are kept as in the
   backup); guests get new unique codes. Catalog tables use `skip`.
4. **Insert** each table via `restore_backup_table` (effective strategy `skip` for copy). After
   `invitation_sections`, usage rows auto-derived by the sync trigger that are not in the backup's
   `media_usages` are deleted (the backup is authoritative). Notifications created during the restore are deleted.
   An audit row `restore_backup` / entity `backup` records the counts plus `created_at`, `source_url` and strategy.

Returns `{strategy, dry_run, tables:{<t>:{rows, inserted, updated, skipped, matched, conflicts}}, conflicts
(first 200), conflict_count, inserted, updated, remapped_user_refs, ignored_tables, created_invitations}`.
**Dry run:** after building the result it raises SQLSTATE `BKDRY` inside the inner block, which rolls back
everything done (including the audit row) while the PL/pgSQL result variable survives; the same report is
returned.

### 6.9 Trigger functions

| Function                           | Security | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `set_updated_at()`                 | INVOKER  | `new.updated_at := now()` (BEFORE UPDATE on 13 tables).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `protect_system_categories()`      | INVOKER  | Blocks deleting a system category, changing `is_system`, and changing name/slug/group_key of a system category (`P0001`, hint `SYSTEM_CATEGORY_PROTECTED`).                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `invitations_status_timestamps()`  | INVOKER  | Sets `published_at` when status becomes published (if null), sets `archived_at` when archived (if null), clears `archived_at` for any other status.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `validate_time_zone()`             | INVOKER  | Rejects `time_zone` values not in `pg_timezone_names` (`22023`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `guard_media_delete()`             | INVOKER  | Counts distinct non-deleted invitations using the file (usages + program images); > 0 raises `P0001` hint `MEDIA_IN_USE`; otherwise deletes remaining usages and nulls `program_items.image_media_id`.                                                                                                                                                                                                                                                                                                                                                                                        |
| `handle_new_user()`                | DEFINER  | AFTER INSERT on `auth.users`: inserts `profiles(id, email, role)` with role `super_admin` when `lower(email) = 'myspecialday.invitation@gmail.com'` (the platform owner), otherwise `viewer` (no admin access); `on conflict (id) do nothing`. Public sign-up is disabled, so users are created only from the Supabase dashboard / CLI.                                                                                                                                                                                                                                                       |
| `audit_row_change()`               | DEFINER  | Generic audit for `invitations`, `guests`, `rsvp_responses`, `event_categories` (insert/update/delete) and `wishes` (update/delete). Action `create` / `delete` / `update`; for invitations updates are refined to `soft_delete`, `restore`, `publish`, `archive`, `unarchive`, `unpublish`. Updates store a `diff` `{column: {from, to}}` excluding `created_at`/`updated_at`, and are skipped when nothing else changed. Summary `<Noun> "<title/name/respondent_name>" <verb>` or `RSVP received from "<name>" (<attendance>)` for guest RSVP inserts; actor = `auth.uid()` and its email. |
| `audit_media_change()`             | DEFINER  | Media audit: `create`, `delete`, or `replace` when `storage_key` changes (caption/alt edits are not logged). Summary `Media "<original_name/embed_url/storage_key>" added/deleted/replaced`.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `invitation_sections_sync_media()` | DEFINER  | Calls `refresh_section_media(new.id)`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `wishes_moderation_stamp()`        | INVOKER  | When `status` changes: `moderated_at = now()`, `moderated_by = auth.uid()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `audit_logs_immutable()`           | INVOKER  | See [section 8](#8-audit-log-immutability-and-the-privacy-redaction-exception).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `notify_new_rsvp()`                | DEFINER  | **Unused**: its trigger `rsvp_responses_notify` was dropped in `20261229000900` (notifications are now written by `rsvp_submit_core`). The function still exists.                                                                                                                                                                                                                                                                                                                                                                                                                             |

---

## 7. Triggers

All non-internal triggers on the local database that call project functions (27). All are `FOR EACH ROW`.

| Table                 | Trigger                              | Timing / events                      | Function                           |
| --------------------- | ------------------------------------ | ------------------------------------ | ---------------------------------- |
| `auth.users`          | `on_auth_user_created`               | AFTER INSERT                         | `handle_new_user()`                |
| `audit_logs`          | `audit_logs_no_update`               | BEFORE UPDATE                        | `audit_logs_immutable()`           |
| `event_categories`    | `event_categories_audit`             | AFTER INSERT OR UPDATE OR DELETE     | `audit_row_change()`               |
| `event_categories`    | `event_categories_protect_system`    | BEFORE UPDATE OR DELETE              | `protect_system_categories()`      |
| `event_categories`    | `event_categories_set_updated_at`    | BEFORE UPDATE                        | `set_updated_at()`                 |
| `event_details`       | `event_details_set_updated_at`       | BEFORE UPDATE                        | `set_updated_at()`                 |
| `event_details`       | `event_details_validate_tz`          | BEFORE INSERT OR UPDATE OF time_zone | `validate_time_zone()`             |
| `guests`              | `guests_audit`                       | AFTER INSERT OR UPDATE OR DELETE     | `audit_row_change()`               |
| `guests`              | `guests_set_updated_at`              | BEFORE UPDATE                        | `set_updated_at()`                 |
| `invitation_sections` | `invitation_sections_set_updated_at` | BEFORE UPDATE                        | `set_updated_at()`                 |
| `invitation_sections` | `invitation_sections_sync_media`     | AFTER INSERT OR UPDATE OF content    | `invitation_sections_sync_media()` |
| `invitations`         | `invitations_audit`                  | AFTER INSERT OR UPDATE OR DELETE     | `audit_row_change()`               |
| `invitations`         | `invitations_set_updated_at`         | BEFORE UPDATE                        | `set_updated_at()`                 |
| `invitations`         | `invitations_status_timestamps`      | BEFORE INSERT OR UPDATE OF status    | `invitations_status_timestamps()`  |
| `media_files`         | `media_files_audit`                  | AFTER INSERT OR UPDATE OR DELETE     | `audit_media_change()`             |
| `media_files`         | `media_files_guard_delete`           | BEFORE DELETE                        | `guard_media_delete()`             |
| `media_files`         | `media_files_set_updated_at`         | BEFORE UPDATE                        | `set_updated_at()`                 |
| `profiles`            | `profiles_set_updated_at`            | BEFORE UPDATE                        | `set_updated_at()`                 |
| `program_items`       | `program_items_set_updated_at`       | BEFORE UPDATE                        | `set_updated_at()`                 |
| `rsvp_responses`      | `rsvp_responses_audit`               | AFTER INSERT OR UPDATE OR DELETE     | `audit_row_change()`               |
| `rsvp_responses`      | `rsvp_responses_set_updated_at`      | BEFORE UPDATE                        | `set_updated_at()`                 |
| `rsvp_settings`       | `rsvp_settings_set_updated_at`       | BEFORE UPDATE                        | `set_updated_at()`                 |
| `section_snippets`    | `section_snippets_set_updated_at`    | BEFORE UPDATE                        | `set_updated_at()`                 |
| `templates`           | `templates_set_updated_at`           | BEFORE UPDATE                        | `set_updated_at()`                 |
| `theme_settings`      | `theme_settings_set_updated_at`      | BEFORE UPDATE                        | `set_updated_at()`                 |
| `wishes`              | `wishes_audit`                       | AFTER UPDATE OR DELETE               | `audit_row_change()`               |
| `wishes`              | `wishes_moderation_stamp`            | BEFORE UPDATE                        | `wishes_moderation_stamp()`        |

Tables without project triggers: `app_settings`, `media_usages`, `notifications`, `rsvp_rate_events`,
`site_rebuild_requests`. Wish **inserts** are not audited (a `wish.new` notification is created instead).

---

## 8. Audit log immutability and the privacy-redaction exception

`audit_logs` is append-only:

- `anon` has no privileges; `authenticated` has `SELECT` only (policy `audit_logs: admin read`). Rows are written
  only by SECURITY DEFINER functions/triggers owned by `postgres`.
- Trigger `audit_logs_no_update` (BEFORE UPDATE) runs `audit_logs_immutable()`, whose current body
  (`20261229001000`) is:

```sql
if tg_op = 'UPDATE'
   and current_setting('app.privacy_redaction', true) = 'on'
   and new.diff is null
   and (new.id, new.actor_id, new.action, new.entity, new.entity_id, new.invitation_id, new.created_at)
       is not distinct from (old.id, old.actor_id, old.action, old.entity, old.entity_id, old.invitation_id, old.created_at)
then
  return new;
end if;
raise exception 'audit_logs is append-only' using errcode = '42501';
```

So an UPDATE is allowed **only** when all of these hold:

1. the custom setting `app.privacy_redaction` equals `on` in the current session/transaction
   (`current_setting(..., true)` returns null instead of erroring when it was never set);
2. the new row has `diff IS NULL` (the redaction always clears the diff);
3. the identifying columns `id`, `actor_id`, `action`, `entity`, `entity_id`, `invitation_id` and `created_at` are
   unchanged.

Columns **not** in the comparison - `summary`, `actor_email`, `ip` - may therefore change during a redaction; the
project's functions only replace `summary` and null `diff`. Every other UPDATE raises `42501
'audit_logs is append-only'`.

The flag is set **transaction-locally** (`set_config('app.privacy_redaction', 'on', true)`) only by
`purge_guest_pii()` (non-dry-run) and `erase_guest_data()`, which switch it back `off` before returning; it ends
with the transaction anyway. Because API roles have no UPDATE privilege on `audit_logs`, a client cannot exploit
the flag by setting it itself; only the definer functions (and `service_role`, which has full table privileges)
can update rows.

There is **no DELETE/TRUNCATE trigger**: deletion is prevented for API users only by the missing privileges;
`service_role` still holds `DELETE` and `TRUNCATE` (see the `audit_logs` grants).

---

## 9. Local database vs migrations - differences and caveats

The local database matches the 11 migrations (all applied; function bodies checked for the latest versions:
`is_invitation_public`/`is_media_public` contain the `visibility = 'public'` condition, `save_invitation` /
`duplicate_invitation` include the RSVP privacy fields, `dashboard_stats` excludes test RSVPs,
`audit_logs_immutable` contains the redaction exception, `handle_new_user` contains the owner email). Points worth
knowing:

1. **`service_role` can EXECUTE every `public` function**, including `purge_guest_pii`, `erase_guest_data`,
   `restore_backup`, `backup_remap_column`, `restore_backup_table` and trigger functions, although the migrations
   only `grant ... to authenticated` for some of them. This comes from Supabase's default privileges in schema
   `public` (`pg_default_acl` grants EXECUTE to `anon`, `authenticated`, `service_role` on new functions); the
   migrations revoke from `public`/`anon`/`authenticated` but never from `service_role`. Admin-gated functions
   still refuse service-role calls (no `auth.uid()`), see [6.1](#61-summary-of-all-39-public-functions).
2. **Trigger functions with SECURITY INVOKER** (`set_updated_at`, `protect_system_categories`,
   `invitations_status_timestamps`, `validate_time_zone`, `guard_media_delete`, `wishes_moderation_stamp`,
   `audit_logs_immutable`) are executable by `anon`/`authenticated` (never revoked). Harmless: trigger functions
   cannot be invoked directly.
3. **Default privileges on new tables** in `public` grant `anon`/`authenticated` all table privileges. Migration 5
   revoked them for the tables existing at that time, and each later table (`section_snippets`,
   `rsvp_rate_events`, `wishes`, `site_rebuild_requests`, `app_settings`) revokes explicitly - verified above:
   `anon` has no table privilege on any of them (only column-level SELECT on six `wishes` columns). Future
   migrations must keep doing this.
4. **`notify_new_rsvp()`** still exists but has no trigger (dropped in `20261229000900`).
5. **`app_settings.guest_data_retention_days`** is seeded as `90` but is `365` in the local DB (runtime data).
6. **`restore_backup`** lists `uploaded_by` among user columns; no table has such a column (harmless).
7. **Redaction coverage (observation from the code, not a schema difference).** `erase_guest_data()` redacts audit
   rows by `entity_id` (response ids and the guest id). Deleting the guest's wishes fires `wishes_audit`, whose
   audit row has the _wish_ id as `entity_id` and a summary containing the wish author's name
   (`wishes "<name>" deleted`); that row is not in the redaction set, and `wish.new` notifications (payload
   `wish_id`) are not blanked. `purge_guest_pii()` does cover wishes (it redacts by invitation and entity).
8. **Realtime:** only `public.notifications` is in the `supabase_realtime` publication (RLS applies to Realtime,
   so only admins receive rows).
