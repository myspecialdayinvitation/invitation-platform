# 05 — Backup and recovery

This document explains what can be recovered, from where, and how. It covers the **Backup & recovery** page
(`/admin/backup`), the `restore_backup()` database function, what Supabase's Free plan does and does not
give you, a recommended routine, and step-by-step disaster scenarios.

> **Short version:** archived and trashed invitations can be brought back at any time from the admin. Anything
> **permanently deleted** or **purged** can only come back from a backup file **you** downloaded earlier.
> The Supabase Free plan gives you no downloadable automatic backups.

---

## 1. What exists where

| Situation                                                                                       | Data still in the database?                                                                                                      | How to recover                                                                          |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Invitation **archived**                                                                         | Yes (`status = 'archived'`)                                                                                                      | Invitations → **Archived** tab → ⋯ → **Restore from archive**                           |
| Invitation **moved to trash**                                                                   | Yes (`deleted_at` set)                                                                                                           | **Trash** (`/admin/trash`) → **Restore**                                                |
| Invitation **deleted permanently** (only drafts or trashed items; you type the slug to confirm) | **No** – the row and all its children (details, sections, guests, RSVPs, wishes, media links) are deleted by `ON DELETE CASCADE` | Restore from a backup file (section 4)                                                  |
| Guest or RSVP deleted / **Erase all personal data**                                             | **No**                                                                                                                           | Restore from a backup file. For an erasure request, _don't_ (see §6)                    |
| **Data retention purge** ran (Settings → Data retention)                                        | Rows remain, but names/emails/phones/notes/answers are replaced by “Removed guest”/null and wishes are deleted                   | Technically only from an older backup. **Treat it as irreversible on purpose** (see §6) |
| Media file deleted from the library                                                             | Row and stored file are gone. Deletion is blocked while an active invitation uses the file                                       | Only from a **ZIP** backup that includes media                                          |
| Supabase project **paused** (inactivity)                                                        | Yes                                                                                                                              | Resume it in the Supabase dashboard (§5.1)                                              |
| Supabase project **deleted** / account lost                                                     | No                                                                                                                               | Rebuild a new project (see `04-deployment.md`) and restore a backup file                |

The **Recover archived & trashed invitations** card on `/admin/backup` shows the current number of archived
and trashed invitations and links straight to those lists. Neither needs a backup.

---

## 2. Supabase Free plan: the honest limits

Checked against Supabase's pricing page and docs (December 2026). Re-check them if you change plan:

- **No automatic backups on Free.** Supabase's pricing table lists “Automatic backups: not included” for Free.
  Daily backups (7 days kept) start on the paid Pro plan. Point-in-time recovery is a paid add-on.
- **Supabase backups never include Storage files** (uploaded photos/videos), on any plan.
- **Inactive Free projects get paused** after about 7 days of low activity. This repository's
  `.github/workflows/keepalive.yml` makes a small read-only REST request every Monday and Thursday at 03:17 UTC
  so this should not happen. A paused project keeps its data and can be resumed from the dashboard. Supabase's
  docs currently state a restore window of up to 1 year after pausing.
- **No database dumps from GitHub Actions.** The repository is **public**, so any dump stored as a
  workflow artifact or commit would expose guests' personal data. The backup is made in the admin's browser
  and saved on the admin's own device instead.

So the file you download on `/admin/backup` **is** the backup. Nobody else keeps one for you.

---

## 3. Making a backup

Admin → **System → Backup & recovery** → **Download backup**.

### 3.1 What is in the file

The browser signs in as you (an admin) and reads, 1000 rows at a time in primary-key order (`src/lib/api/backup.ts`):

| Restored later      | Tables                                                                                                                                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Yes                 | `event_categories`, `templates`, `section_snippets`, `media_files`, `invitations`, `event_details`, `theme_settings`, `rsvp_settings`, `invitation_sections`, `program_items`, `media_usages`, `guests`, `rsvp_responses`, `wishes` (skipped if the table does not exist yet) |
| No – reference only | `profiles` (only `id, email, display_name, role`), `audit_logs` (only if **Include activity log** is ticked; off by default)                                                                                                                                                  |
| Never exported      | `notifications`, `rsvp_rate_events`, `site_rebuild_requests`, `app_settings`, Auth users/passwords, Edge Function secrets, Storage files (unless ZIP)                                                                                                                         |

File format (`src/features/backup/format.ts`):

```json
{
  "format": "invitation-platform-backup",
  "version": 1,
  "created_at": "2026-12-29T07:05:00.000Z",
  "source_url": "https://<project-ref>.supabase.co",
  "app_version": "0.1.0",
  "tables": { "invitations": [{ "...every column...": "..." }], "guests": [] },
  "counts": { "invitations": 3, "guests": 120 }
}
```

The file name is `invitation-backup-YYYYMMDD-HHmm.json` in the admin's local time.

### 3.2 Including media files (ZIP)

Tick **Include media files (ZIP)** to get `invitation-backup-YYYYMMDD-HHmm.zip` containing:

- `backup.json`: the same JSON as above.
- `media/<storage key>`: for every `media_files` row, the main file **and** its `thumb`/`poster` variants.
  Files from a bucket other than `media` go under `media/@<bucket>/<key>`.

How the ZIP is built:

- Files are downloaded one by one through Storage (`storage.download`) and appended to a streaming ZIP built
  with `fflate`. Media is stored without re-compression.
- The page shows an estimated size before you start: database `size_bytes` × 1.1. Above **300 MB** it warns
  you, because the finished ZIP is held in the browser's memory until it is saved. Use a computer, not a phone.
- Files that cannot be downloaded are listed in a warning, and the backup still completes.

YouTube/Vimeo embeds are links, so there is nothing to download for them.

The page remembers when you last downloaded a backup **on this device** (browser local storage) and shows it
under the button.

---

## 4. Restoring a backup

Admin → **Backup & recovery** → **Restore from backup** → choose a `.json` or `.zip` file.

### 4.1 What happens, in order

1. **Check the file:** the browser validates it with zod. Files from another app, from a different format
   version, damaged files, or files containing the same invitation twice are rejected with a plain message.
2. **Preview (nothing is changed yet):** the page calls `restore_backup(file, 'skip', dry_run => true)`. The
   database performs the whole restore and then rolls it back. The preview shows:
   - Per table: **In file / Already here / Missing (new) / Conflicts**.
   - Every invitation in the file with its address, status, whether it is in the trash, whether it is
     **still here** or **missing**, and its number of guests and RSVPs.
   - A note when the backup comes from a **different Supabase project** (`source_url` differs).
3. **Choose a strategy:**

   | Option on screen                           | `p_strategy` | Effect                                                                                                                                                                                                                                                                                                                                                                           |
   | ------------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | **Only add what is missing (recommended)** | `skip`       | Rows whose id still exists are left untouched. Deleted rows come back exactly as they were.                                                                                                                                                                                                                                                                                      |
   | **Replace existing items with the backup** | `overwrite`  | Rows whose id exists are changed back to the backup version. You must type `overwrite` to confirm. Rows created after the backup are **kept**, not deleted.                                                                                                                                                                                                                      |
   | **Restore invitations as new copies**      | `copy`       | Every invitation in the file is inserted again as a **new draft**: new ids, address `<slug>-restored` (then `-restored-2`, …), title + “ (restored)”, new guest codes, together with its details, theme, RSVP settings, sections, program, media links, guests, RSVPs and wishes. Nothing existing changes. Categories, templates, snippets and media are added only if missing. |

4. **Restore:**
   - For a ZIP, media files that are missing in Storage are uploaded first (`upsert: false`). Files that
     already exist are left alone and counted as “already there”.
   - Then `restore_backup()` runs **once, in a single database transaction**. If it fails, _nothing_ is
     changed (media uploaded in the previous step stays, but nothing references it).
5. **Result:** the page shows per-table **Added / Replaced / Unchanged / Conflicts**, a list of skipped items
   with reasons, and links to new draft copies.

### 4.2 How `restore_backup()` behaves (migration `20261229001100_backup_restore.sql`)

- **Who can run it:** only active admins (`is_admin()`, otherwise error `42501`). Execute is granted to
  `authenticated` only (not `anon`). The helper functions `restore_backup_table` and `backup_remap_column`
  cannot be called through the API.
- **Order:** tables are restored in foreign-key order: categories → templates → snippets → media files →
  invitations → details/theme/RSVP settings → sections → program → media links → guests → RSVPs → wishes.
- **Generic and future-proof:** columns are discovered from the database catalog. Only columns present in the
  file are written, so columns added after the backup was made get their defaults. Generated columns (e.g.
  `rsvp_responses.email_norm`) are recomputed, never copied.
- **Conflicts never abort the restore.** A row that clashes on another unique value or whose parent is missing
  is **skipped and reported**. Examples of clashes: the same invitation address (slug), the same guest code,
  a second active RSVP for one guest, a category slug.
- **Bad data aborts the restore.** Anything else, such as a value that breaks a check rule, aborts the whole
  restore with “Could not restore <table>: …”, and nothing changes.
- **Accounts from another project:** user references that don't exist here are set to the admin who is
  restoring. These are `owner_id`, `created_by`, `uploader_id`, `moderated_by` and any column that references
  `profiles`. Admin accounts themselves are never restored; create them in Supabase Auth.
- **Same catalog item under another id:** a category (same slug, or same group + name), template (same slug
  or name) or media file (same bucket + storage key) that exists under a different id is **matched** to the
  existing row. References follow it. This makes backups from another project restorable even though the
  seeded system templates have different ids there.
- **Media links:** inserting a section normally regenerates its media links automatically (trigger). The
  restore makes the backup's media-link rows win, so a round trip is exact.
- **No false alerts:** notifications created during the restore are removed.
- **Audit:** one “Backup restored (…)” entry is written to the activity log. The normal per-row entries (e.g.
  “Guest … created”) also appear.
- **What is never restored:** `profiles`, `audit_logs`, `notifications`, `rsvp_rate_events`.

Tested by `supabase/tests/backup_restore.test.sql` (42 pgTAP checks, including an identical round trip after a
permanent delete) and the Playwright spec `e2e/backup.spec.ts`.

### 4.3 Limits to know

- The restore is one API call, so it is subject to the database statement timeout for the `authenticated` role
  (Supabase default: 8 s). Normal backups restore in well under a second. A huge file with thousands of
  conflicting rows could time out; in that case nothing is changed.
- A **JSON-only** backup restored into a **new** project gives you media records but no files. Use the ZIP
  backup for that case.
- In **copy** mode a copy of a trashed invitation goes to the trash too, because `deleted_at` is kept.

---

## 5. Disaster scenarios

### 5.1 The site shows errors / “project paused”

1. Sign in to the Supabase dashboard and open the project. If it says **Paused**, click **Resume project** and
   wait until it is active (a few minutes).
2. In GitHub → **Actions** → **Keep Supabase active**, run the workflow manually. It should report `HTTP 200`.
3. Check why keepalive did not run: repository variables, or workflows disabled on an inactive repository.
4. No restore is needed; the data was kept.

### 5.2 An invitation was deleted permanently

1. Find the most recent backup file made **before** the deletion.
2. Admin → **Backup & recovery** → **Restore from backup** → choose the file.
3. In the preview, the invitation is listed as **missing**.
4. Keep **Only add what is missing**, then click **Restore backup**. The invitation comes back with its
   original address, guest codes, RSVPs and wishes, so existing personal links work again.
5. Changes made after that backup was taken are not in it. Re-enter them manually.

If the address is now used by another invitation, the old one is skipped as a conflict. Choose **Restore
invitations as new copies** instead; it becomes `<slug>-restored` with **new** guest codes, so old guest links
won't open it.

### 5.3 Something was edited by mistake (wrong guests, broken design)

- Use **Replace existing items with the backup** (type `overwrite`). Be aware that it reverts **every** item in
  the file that still exists, not just one invitation.
- To repair a single invitation, **Restore invitations as new copies** is safer: compare the copy, then
  delete whichever version you don't want.

### 5.4 Accidental data-retention purge

**Irreversible by design.** The purge anonymises guests, RSVP answers, matching activity-log entries and
notifications, and deletes wishes of events that ended more than N days ago. It is only started by an admin in
Settings → Data retention (**Check what would be removed**, then confirm); nothing runs it on a schedule.

Purged rows still exist, so a `skip` restore will **not** bring names back. An `overwrite` restore from an
older backup technically would. Only do that if the purge was a genuine mistake and you have a lawful reason to
keep the data. Otherwise, after a purge, **delete older backup files** too: under RA 10173 a backup holding
data you were supposed to delete is still personal data you hold.

### 5.5 The Supabase project or account is gone

1. Create a new project and deploy everything as described in `04-deployment.md` (migrations, seed, secrets,
   Edge Functions, auth settings, GitHub variables).
2. Create your admin user.
3. Restore the newest **ZIP** backup with **Only add what is missing**. Media files are uploaded first, then
   the data. User references are mapped to you, and seeded templates/categories are matched by slug.
4. Re-publish: published invitations keep their status. The scheduled site rebuild (every 30 minutes) or a
   manual run of the **Deploy to GitHub Pages** workflow regenerates the link previews.

### 5.6 A guest asks to be erased

Use the guest's menu → **Erase all personal data…** (`erase_guest_data()`): it deletes the guest, their RSVPs
and wishes, and scrubs the matching guest, RSVP and wish entries in the activity log and the related notifications.
Afterwards, remember that **older
backup files still contain them**. Do not restore those backups with **overwrite**, and delete them when no
longer needed. A `skip` restore _would_ re-add an erased guest, so check the preview before restoring an old
file.

---

## 6. Recommended routine

| When                                                                                                   | What                                                                                                             |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Weekly while any event is active (and right after RSVPs close)                                         | Download a **JSON** backup                                                                                       |
| Monthly, and after uploading many photos                                                               | Download a **ZIP** backup (with media)                                                                           |
| Before risky work: bulk CSV import, big design changes, data-retention purge, restoring another backup | Download a JSON backup first                                                                                     |
| Twice a year                                                                                           | **Test** a backup: restore it with **Restore invitations as new copies**, check one copy, then delete the copies |
| After each event + retention period                                                                    | Run the retention purge, then delete backup files older than the purge                                           |

Storing backups safely, as also shown on the page:

- A backup contains guests' names, emails, phone numbers and RSVP answers. It is personal data under the
  Philippine **Data Privacy Act (RA 10173)**.
- Keep it on **encrypted** storage you control: an encrypted laptop disk, or a private cloud folder with 2-step
  verification. Never send it by chat or email, and never put it in the GitHub repository.
- Keep only a few recent copies and delete old ones.
- If a backup file is lost or leaked, treat it as a possible personal-data breach (see
  `06-security-and-privacy.md`: NPC notification within 72 hours where required).

---

## 7. Related code

| Piece                                                    | File                                                                                                 |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Page                                                     | `src/pages/admin/BackupRecoveryPage.tsx` (route `/admin/backup`)                                     |
| Download card / restore card                             | `src/features/backup/BackupDownloadCard.tsx`, `src/features/backup/RestoreCard.tsx`                  |
| Format, validation, naming, preview, ZIP manifest (pure) | `src/features/backup/format.ts`, `src/features/backup/zip.ts`                                        |
| API (export, ZIP, media upload, RPC, counts)             | `src/lib/api/backup.ts`                                                                              |
| Database function                                        | `supabase/migrations/20261229001100_backup_restore.sql`                                              |
| Tests                                                    | `src/features/backup/backup.test.ts`, `supabase/tests/backup_restore.test.sql`, `e2e/backup.spec.ts` |
