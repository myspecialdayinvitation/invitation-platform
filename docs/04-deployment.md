# 04 — Deployment

How to stand the platform up from nothing, how the current production is wired, how to move it to a custom
domain, and how to verify a deployment. Everything here is checked against the repository as of commit
`269d75e` (27 commits on `main`). Where something cannot be checked from the repository (hosted dashboard
settings), this document says so.

> **Short version:** GitHub Pages serves a static SPA built by GitHub Actions. Supabase provides Postgres +
> RLS, Auth (admin only), the public `media` storage bucket and two Edge Functions (`submit-rsvp`,
> `trigger-publish`). The browser only ever gets the **public** anon/publishable key; the service-role key
> lives only inside the Edge Function runtime.

---

## 1. Current production at a glance

| Item                   | Value                                                                                                                                                                            | Source                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Public site            | `https://myspecialdayinvitation.github.io/invitation-platform/`                                                                                                                  | `README.md`, `vite.config.ts`                                                                 |
| Admin                  | `/invitation-platform/admin`                                                                                                                                                     | `README.md`                                                                                   |
| GitHub repo            | `myspecialdayinvitation/invitation-platform` (public, default branch `main`)                                                                                                     | `package.json`, `gh repo view`                                                                |
| Pages build type       | `workflow` (Source = GitHub Actions), no custom domain (`cname: null`)                                                                                                           | `gh api repos/…/pages`                                                                        |
| Supabase project ref   | `wqydewbxutnlazshutxq`                                                                                                                                                           | `PROJECT_REF` default in `scripts/apply-remote-migration.sh` and `scripts/deploy-function.sh` |
| Supabase URL           | `https://wqydewbxutnlazshutxq.supabase.co`                                                                                                                                       | repository variable `VITE_SUPABASE_URL`                                                       |
| Browser key            | a **publishable** key (`sb_publishable_…`) stored in repository variable `VITE_SUPABASE_ANON_KEY`                                                                                | repository variables                                                                          |
| Postgres major version | 17                                                                                                                                                                               | `supabase/config.jsonc` → `db.major_version`                                                  |
| Supabase region        | `ap-northeast-1` (Tokyo, Japan) for the existing project (verified via the Management API, 2026-12-29); stated in the guest privacy notice (`src/pages/public/PrivacyPage.tsx`). | —                                                                                             |
| Owner admin email      | `myspecialday.invitation@gmail.com` (auto `super_admin`)                                                                                                                         | `handle_new_user()` in migrations                                                             |

---

## 2. Create the Supabase project

1. <https://supabase.com/dashboard> → **New project**.
   - **Region:** pick deliberately; it cannot be changed later without migrating. Guests are in the
     Philippines; the existing project is documented as Tokyo (`ap-northeast-1`), Singapore
     (`ap-southeast-1`) is the other nearby option. Whatever you pick, update the "servers in …" sentence in
     `src/pages/public/PrivacyPage.tsx` so the privacy notice stays true (see `06-security-and-privacy.md` §9).
   - Postgres version must be **17** (matches `db.major_version` in `supabase/config.jsonc`).
   - Save the database password in a password manager. It is not needed by the app and must never be
     committed.
2. Note the **project ref** (the subdomain of `https://<ref>.supabase.co`) and, under _Project Settings → API
   Keys_, the **publishable** (or legacy **anon**) key. Never copy the secret / service-role key anywhere.
3. _Account → Access Tokens_: create a **personal access token** if you will use the Management-API scripts
   (`SUPABASE_ACCESS_TOKEN`). Keep it local; revoke it when done.

### 2.1 Auth settings (Dashboard → Authentication)

`supabase/config.jsonc` only configures the **local** stack (`npx supabase start`). The hosted project is
configured in the dashboard (or with `supabase config push`, which this repo does not use). Set these to
match the local configuration:

| Setting                              | Value                                                             | Local config key                                                          |
| ------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Allow new users to sign up           | **Off**                                                           | `auth.enable_signup: false`                                               |
| Anonymous sign-ins                   | Off                                                               | `auth.enable_anonymous_sign_ins: false`                                   |
| Manual linking                       | Off                                                               | `auth.enable_manual_linking: false`                                       |
| Minimum password length              | **10**                                                            | `auth.minimum_password_length: 10`                                        |
| Password requirements                | none (length only)                                                | `auth.password_requirements: ""`                                          |
| JWT expiry                           | **3600 s** (1 h)                                                  | `auth.jwt_expiry: 3600`                                                   |
| Refresh token rotation               | **On**, reuse interval 10 s                                       | `enable_refresh_token_rotation: true`, `refresh_token_reuse_interval: 10` |
| Secure email change (double confirm) | On                                                                | `auth.email.double_confirm_changes: true`                                 |
| Confirm email                        | Off (admins are created confirmed or via invite)                  | `auth.email.enable_confirmations: false`                                  |
| Site URL                             | `https://myspecialdayinvitation.github.io/invitation-platform/`   | local: `http://127.0.0.1:5173/invitation-platform/`                       |
| Redirect URLs (allow-list)           | `https://myspecialdayinvitation.github.io/invitation-platform/**` | local: exact `…/admin/reset-password` URLs                                |

Password-reset and invite emails land on `/admin/reset-password` (`README.md`, "Production auth settings").
The redirect allow-list must therefore cover that path.

Things that are **not** configured anywhere in the repo (decide consciously): custom SMTP (the built-in
Supabase mailer is heavily rate-limited — local config shows `rate_limit.email_sent: 2` per hour), CAPTCHA,
session time-box / inactivity timeout, leaked-password protection, and MFA. See
`06-security-and-privacy.md` §10.

---

## 3. Apply the database schema

Migrations live in `supabase/migrations/` and **must be applied in filename order**:

```
20261229000100_core_schema.sql
20261229000200_rls.sql
20261229000300_functions.sql
20261229000400_storage.sql
20261229000500_api_grants.sql
20261229000600_builder.sql
20261229000700_refresh_system_templates.sql
20261229000800_media_library.sql
20261229000900_guests_rsvp.sql
20261229001000_sharing_privacy_wishes.sql
20261229001100_backup_restore.sql
```

### Option A — Supabase CLI (preferred when available)

The CLI is a dev dependency (`supabase` `^3.8.0` in `package.json`).

```bash
npx supabase login                                  # or export SUPABASE_ACCESS_TOKEN=...
npx supabase link --project-ref <ref>               # asks for the database password
npx supabase db push                                # applies pending migrations in order
```

### Option B — Management API script (no CLI / no DB password)

`scripts/apply-remote-migration.sh` applies **one** file per call through
`POST https://api.supabase.com/v1/projects/$PROJECT_REF/database/query`. It:

- skips the file if its version is already in `supabase_migrations.schema_migrations`;
- otherwise wraps the file in `begin; … insert into supabase_migrations.schema_migrations (version, name) …; commit;`
  so the migration and its bookkeeping succeed or fail together;
- defaults `PROJECT_REF` to `wqydewbxutnlazshutxq` — **override it for a new project**.

```bash
export SUPABASE_ACCESS_TOKEN=...            # personal access token, never commit
export PROJECT_REF=<ref>                    # REQUIRED for any project other than the current one
for f in $(ls supabase/migrations/*.sql | sort); do
  scripts/apply-remote-migration.sh "$f" || break
done
```

> [!NOTE]
> Option B records migrations the same way the CLI does, so the two can be mixed later (`db push` will see
> them as applied). The script needs `curl` and `jq`.

### 3.1 Seed reference data (once)

`supabase/seed.sql` is generated from `src/lib/catalog/*.ts` (`npm run seed:generate`). It contains only
reference data (system event categories, templates) and is written to be idempotent (`on conflict`). Run it
once after the migrations — Supabase SQL editor (paste the file) or:

```bash
psql "<connection string from Dashboard → Connect>" -f supabase/seed.sql
```

`npx supabase db push` does **not** run the seed against a remote project.

### 3.2 Storage bucket

Nothing to do by hand: `20261229000400_storage.sql` creates the bucket `media` (public read, 50 MiB
`file_size_limit`, MIME allow-list) and its admin-only write policies. Verify under _Storage → Buckets_.

---

## 4. Create the owner admin

Public sign-up is disabled, so the first user is created by hand:

1. _Authentication → Users → Add user → Create new user_: email `myspecialday.invitation@gmail.com`, a strong
   password (≥ 10 characters), tick **Auto Confirm User**. (Alternatively _Send invitation_; the invite link
   lands on `/admin/reset-password` where the password is chosen.)
2. The `on auth.users insert` trigger `handle_new_user()` creates the `public.profiles` row. Only that exact
   email (case-insensitive) becomes `super_admin`; **every other account becomes `viewer`** (no admin
   access).
3. Additional admins: create/invite the user, then have the super admin raise their role (profiles are only
   updatable by an admin — RLS policy `profiles: admin can update`).

Never run `scripts/create-dev-admin.sh` against production — it refuses to run unless `API_URL` is
`http://127.0.0.1:*` or `http://localhost:*`.

If you use a **different owner email** for a new deployment, the email is hard-coded in `handle_new_user()`
(migrations) and in `PRIVACY_CONTACT` (`src/pages/public/PrivacyPage.tsx`); change both via a new migration
and a code change.

---

## 5. Edge Functions

Two functions live in `supabase/functions/` (shared, unit-tested logic in `_shared/`).

| Function          | Who calls it                                                   | Purpose                                                                                                       |
| ----------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `submit-rsvp`     | anonymous guests (public page) and the admin (`config` action) | actions `lookup`, `submit`, `invitation` (private content for a valid guest code), `wish`, `config`           |
| `trigger-publish` | signed-in admins only                                          | asks GitHub to rebuild Pages (`repository_dispatch` type `publish`) so link previews refresh; `status` action |

### 5.1 Secrets

Set with `npx supabase secrets set --project-ref <ref> NAME=value` or _Dashboard → Edge Functions → Secrets_.
`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected by the platform — do not set
them yourself.

| Secret                  | Used by            | Required?                     | Effect                                                                                                                                                                                                                                                                        |
| ----------------------- | ------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RSVP_IP_SALT`          | `submit-rsvp`      | **Yes**                       | Salt for the SHA-256 IP and device hashes. Without it every guest action (lookup, submit, invitation, wish) returns `503 NOT_CONFIGURED`; only `config` works. Generate with `openssl rand -hex 32`. Changing it resets duplicate-by-device detection and rate-limit buckets. |
| `RESEND_API_KEY`        | `submit-rsvp`      | Optional                      | Email via Resend. Emails are sent **only if both** this and `RSVP_EMAIL_FROM` are set.                                                                                                                                                                                        |
| `RSVP_EMAIL_FROM`       | `submit-rsvp`      | Optional                      | Sender, on a domain verified in Resend.                                                                                                                                                                                                                                       |
| `RSVP_ALLOWED_ORIGINS`  | **both** functions | Optional                      | Comma-separated extra CORS origins, appended to the built-in list (`https://myspecialdayinvitation.github.io`, `http://127.0.0.1:5173`, `http://localhost:5173`, `http://127.0.0.1:4173`).                                                                                    |
| `RSVP_BURST_LIMIT`      | `submit-rsvp`      | Optional — **local/e2e only** | Overrides the in-memory per-IP burst limit (default 6 requests / 10 s). The README sets it to 200 for local e2e; **do not set it in production.**                                                                                                                             |
| `GITHUB_DISPATCH_TOKEN` | `trigger-publish`  | Optional                      | Fine-grained GitHub token with **Contents: read and write** on the repo. Without it the function answers `{configured:false}` and previews refresh on the 30-minute schedule instead.                                                                                         |
| `GITHUB_REPOSITORY`     | `trigger-publish`  | Optional                      | `owner/repo`; defaults to `myspecialdayinvitation/invitation-platform`.                                                                                                                                                                                                       |

```bash
npx supabase secrets set --project-ref <ref> RSVP_IP_SALT="$(openssl rand -hex 32)"
# optional
npx supabase secrets set --project-ref <ref> RESEND_API_KEY=... RSVP_EMAIL_FROM="My Special Day <rsvp@your-domain>"
npx supabase secrets set --project-ref <ref> GITHUB_DISPATCH_TOKEN=github_pat_...
```

### 5.2 Deploy

Both functions must be deployed **without** gateway JWT verification:

```bash
npx supabase functions deploy submit-rsvp     --project-ref <ref> --no-verify-jwt
npx supabase functions deploy trigger-publish --project-ref <ref> --no-verify-jwt
```

`supabase/config.jsonc` also sets `verify_jwt: false` for both, but pass the flag explicitly.

Without the CLI, `scripts/deploy-function.sh <name>` does the same through the Management API: a multipart
`POST https://api.supabase.com/v1/projects/$PROJECT_REF/functions/deploy?slug=<name>` with metadata
`{entrypoint_path: "<name>/index.ts", import_map_path: "<name>/deno.json", verify_jwt: false}` and every
`*.ts`/`*.json` file under `<name>/` and `_shared/` (excluding `*.test.ts`). It also defaults `PROJECT_REF`
to `wqydewbxutnlazshutxq`:

```bash
SUPABASE_ACCESS_TOKEN=... PROJECT_REF=<ref> scripts/deploy-function.sh submit-rsvp
SUPABASE_ACCESS_TOKEN=... PROJECT_REF=<ref> scripts/deploy-function.sh trigger-publish
```

**Why `trigger-publish` is also `--no-verify-jwt` although it is admin-only:** the handler authenticates the
caller itself — it requires an `Authorization` bearer token, validates it with `auth.getUser(token)`, then
calls the `is_admin()` RPC _as that user_, and returns `403 FORBIDDEN` otherwise
(`supabase/functions/trigger-publish/index.ts`, `handler.ts`). Doing it in code (a) lets the browser's CORS
pre-flight `OPTIONS` request (which carries no token) be answered, and (b) does not depend on the gateway's
legacy JWT check, which Supabase documents as not covering the new publishable/secret API keys and
asymmetric JWT signing keys (this project's browser key is a `sb_publishable_…` key). A valid JWT alone is
not enough: the user must be an active admin.

### 5.3 What the functions need from the database

Both functions call `SECURITY DEFINER` database functions that are executable **only by `service_role`**:
`rsvp_rate_hit`, `rsvp_lookup_core`, `rsvp_submit_core`, `get_invitation_for_guest_core`, `wish_submit_core`
(verified with `has_function_privilege` on the local stack). They therefore require the migrations from §3.

---

## 6. GitHub Pages

### 6.1 Repository settings

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.** (A legacy branch source is still
   recorded in the API response — `legacy-static-invitation` — but is irrelevant while the build type is
   `workflow`.)
2. **Settings → Secrets and variables → Actions → Variables** (repository _variables_, not secrets — both
   values are public by design and end up in the JS bundle):

   | Variable                 | Value                                          |
   | ------------------------ | ---------------------------------------------- |
   | `VITE_SUPABASE_URL`      | `https://<ref>.supabase.co`                    |
   | `VITE_SUPABASE_ANON_KEY` | the project's publishable (or legacy anon) key |

   The build fails fast with `::error::Repository variables VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set.`
   if either is missing.

3. Optional: protect `main` (required reviews / status checks). Not configured by this repo.

### 6.2 `deploy.yml` — Deploy to GitHub Pages

Triggers:

| Trigger                              | When                                                               | Runs lint + unit tests? |
| ------------------------------------ | ------------------------------------------------------------------ | ----------------------- |
| `push` to `main`                     | every code change                                                  | yes                     |
| `repository_dispatch` type `publish` | sent by `trigger-publish` (only if `GITHUB_DISPATCH_TOKEN` is set) | no                      |
| `schedule` `*/30 * * * *`            | every 30 min — fallback refresh of link previews                   | no                      |
| `workflow_dispatch`                  | manual (_Actions → Deploy to GitHub Pages → Run workflow_)         | yes                     |

Steps: `npm ci` → (lint, `npm test`) → `npm run build` (`tsc --noEmit && vite build`, which injects the CSP
meta tag) → check `dist/404.html` and `dist/index.html` exist → `node scripts/prerender-invitations.ts dist`
(writes `dist/invite/<slug>/index.html` with Open Graph tags for **published + public** invitations, read
with the anon key) → **security headers check** (CSP meta present; no inline `<script>` in `index.html` /
`404.html`) → upload artifact → `actions/deploy-pages`. `concurrency: pages`, never cancels a running deploy.
Permissions: `contents: read`, `pages: write`, `id-token: write`.

> [!WARNING]
> GitHub disables scheduled workflows in public repositories after **60 days without repository activity**
> (noted in the workflow). When that happens both the 30-minute refresh and the keep-alive below stop.
> Re-enable them in the Actions tab.

### 6.3 `keepalive.yml` — Keep Supabase active

Free Supabase projects pause after 7 days of inactivity. This workflow runs `17 3 * * 1,4` (Mon and Thu,
03:17 UTC) and on demand, and does one read-only
`GET $VITE_SUPABASE_URL/rest/v1/invitations?select=id&limit=1` with the anon key. Anything but HTTP 200 fails
the job with a hint to restore the project in the dashboard. Note that the 30-minute deploy schedule also
queries Supabase (prerender step) and thus keeps the project active too, as long as schedules are enabled.

---

## 7. Moving to a custom domain

Nothing for a custom domain is configured today. The site path `/invitation-platform/` is hard-coded in
several places that must change together. Example below: serving at the root of `https://invite.example.com/`.

### 7.1 DNS and GitHub

1. (Recommended) Verify the domain for the **account/organisation** (_Settings → Pages → Add a domain_) to
   prevent takeover.
2. DNS at your registrar:
   - **Subdomain** (`invite.example.com`): `CNAME invite → myspecialdayinvitation.github.io`
   - **Apex** (`example.com`): `A` records `185.199.108.153`, `185.199.109.153`, `185.199.110.153`,
     `185.199.111.153` and optionally `AAAA` `2606:50c0:8000::153`, `2606:50c0:8001::153`,
     `2606:50c0:8002::153`, `2606:50c0:8003::153` (plus `www` CNAME to `myspecialdayinvitation.github.io`).
3. _Repo → Settings → Pages → Custom domain_ → enter the domain → wait for the DNS check → tick **Enforce
   HTTPS** once the certificate is issued. With **GitHub Actions** as the source, a `CNAME` file in the
   artifact is **not used**; the setting in the UI is what counts (adding `public/CNAME` does no harm).
4. GitHub then redirects `myspecialdayinvitation.github.io/invitation-platform/*` to the custom domain.

### 7.2 Code changes (all required, in one commit)

| File                                                                                                         | Change                                                                                                                                                   | Why                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `vite.config.ts`                                                                                             | `export const BASE_PATH = '/invitation-platform/'` → `'/'`                                                                                               | Vite `base`; also drives `import.meta.env.BASE_URL`, which the router basename (`src/routes.tsx`) and `publicInvitationUrl()` use |
| `src/features/sharing/og.ts`                                                                                 | `SITE_ORIGIN = 'https://invite.example.com'`, `SITE_BASE = '/'`                                                                                          | Open Graph URLs/images in pre-rendered pages                                                                                      |
| `src/lib/links.ts`                                                                                           | `PUBLIC_SITE_ORIGIN = 'https://invite.example.com'`                                                                                                      | absolute invitation / guest links, QR codes                                                                                       |
| `public/spa-404.js`                                                                                          | `pathSegmentsToKeep = 1` → `0`                                                                                                                           | SPA deep-link redirect; 1 only because the site lived under `/invitation-platform/`                                               |
| `public/404.html`                                                                                            | `<script src="/invitation-platform/spa-404.js">` → `/spa-404.js`                                                                                         | files in `public/` are not rewritten by Vite                                                                                      |
| `index.html`                                                                                                 | default `og:image` content `https://myspecialdayinvitation.github.io/invitation-platform/og/default.jpg` → new origin                                    | static fallback preview                                                                                                           |
| `supabase/functions/submit-rsvp/handler.ts`, `supabase/functions/trigger-publish/handler.ts`                 | add the new origin to `DEFAULT_ALLOWED_ORIGINS` **or** set `RSVP_ALLOWED_ORIGINS=https://invite.example.com` (no code change, applies to both functions) | CORS + origin check; otherwise browsers get `403 FORBIDDEN` / CORS errors on RSVP, private pages, wishes and publish              |
| `playwright.config.ts`, `e2e/**`, `src/features/sharing/sharing.test.ts`, `scripts/generate-og-defaults.mjs` | update `/invitation-platform/` expectations                                                                                                              | tests/tools assume the old base                                                                                                   |
| `README.md`                                                                                                  | live URLs                                                                                                                                                | docs                                                                                                                              |

`src/lib/publishHook.ts` (`GITHUB_REPO`) and the functions' `DEFAULT_REPO` refer to the **repository**, not
the domain — leave them unless the repo is renamed. If the Supabase CSP origin changes, nothing to do: the CSP
is derived from `VITE_SUPABASE_URL` at build time.

### 7.3 Supabase

- _Authentication → URL Configuration_: **Site URL** `https://invite.example.com/`; **Redirect URLs**
  `https://invite.example.com/**` (keep the old github.io entry until the switch is complete, then remove it).
- Redeploy both functions if you edited `DEFAULT_ALLOWED_ORIGINS`, or set `RSVP_ALLOWED_ORIGINS` (secrets
  take effect on the next cold start; redeploying forces it).
- Re-send invitation links: guest links and QR codes already shared point to the github.io URL; GitHub's
  redirect keeps them working only while the custom domain stays configured on this repo.

---

## 8. Verification checklist

Run after every fresh deployment (items marked ★ after every release).

**GitHub**

- [ ] ★ _Actions → Deploy to GitHub Pages_: latest run green, including "Security headers check" and
      "Pre-render link previews".
- [ ] _Settings → Pages_: Source = GitHub Actions; "Your site is live at …"; Enforce HTTPS on.
- [ ] _Actions → Keep Supabase active → Run workflow_: green, log shows `HTTP 200`.
- [ ] Repository variables `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` point at the intended project.

**Static site**

- [ ] ★ Open `/invitation-platform/admin/categories` directly in a fresh tab → the admin login (or the page)
      loads, not a GitHub 404 (SPA fallback works).
- [ ] View source of the home page → `<meta http-equiv="Content-Security-Policy" …>` is present and its
      `connect-src` contains your Supabase origin and `wss://<ref>.supabase.co`.
- [ ] Browser console on a public invitation shows **no CSP violations**.
- [ ] Open `/invitation-platform/privacy` → privacy notice renders; hosting location sentence is correct.

**Auth**

- [ ] Sign in as the owner → the admin dashboard loads (a `viewer` would get the "no admin access" screen
      instead). SQL check: `select email, role from public.profiles;` → owner is `super_admin`.
- [ ] A sign-up attempt is impossible (no sign-up UI; API returns "Signups not allowed").
- [ ] _Forgot password_ → email arrives → link opens `/admin/reset-password` on the production origin (not
      `localhost`) → new password (≥ 10 chars) works.
- [ ] _Settings → Sessions & sign-in → Sign out on all devices_ → this and other browsers are signed out
      (within the 1 h access-token lifetime for other devices).

**Database / RLS**

- [ ] Signed out, `GET /rest/v1/guests?select=id` with the anon key returns `[]` (RLS), and
      `GET /rest/v1/invitations?select=slug` lists only published **public** invitations.
- [ ] _Dashboard → Advisors → Security Advisor_: review all findings (expect "leaked password protection
      disabled" on the Free plan).

**Edge Functions**

- [ ] _Settings → Email notifications_ (admin) shows "not configured" unless both Resend secrets exist (it
      calls the `config` action, so a reply at all proves `submit-rsvp` is deployed and reachable). The UI does
      not display whether `RSVP_IP_SALT` is set — the RSVP test below proves it (a missing salt gives "RSVP is
      temporarily unavailable").
- [ ] ★ Create a test invitation with RSVP enabled → _Test RSVP_ in the wizard succeeds; or on the public
      page submit an RSVP (wait > 2.5 s before sending) → it appears under _Guests → Responses_ and a notification
      appears in the bell.
- [ ] Private invitation: open `/invite/<slug>` without `?g=` → "personal link" message; with a valid
      `?g=CODE` → content and the guest's name.
- [ ] Publish an invitation → toast says either "rebuild requested" (token configured) or "previews refresh
      within about 30 minutes" (not configured). After the next deploy, paste the link into Messenger/Viber →
      title and image preview appear.
- [ ] `curl -i -X OPTIONS https://<ref>.supabase.co/functions/v1/submit-rsvp -H 'Origin: <site origin>'` →
      `200` with `access-control-allow-origin: <site origin>`.

**Storage**

- [ ] Upload a JPEG photo in _Media_ → it is stored as WebP; download it and confirm no EXIF/GPS
      (`exiftool file.webp`).
- [ ] _Storage → Buckets → media_: public, 50 MB limit, MIME list as in §3.2.

---

## 9. Routine operations

- **New migration:** add `supabase/migrations/<timestamp>_<name>.sql`, test locally (`npm run db:reset`,
  `npm run test:db`), then apply with `db push` or `scripts/apply-remote-migration.sh <file>` _before_
  pushing front-end code that depends on it.
- **Function change:** redeploy with `--no-verify-jwt` (§5.2). Functions are not deployed by GitHub Actions.
- **Rotate keys:** if the service-role/secret key may have leaked, rotate it in the dashboard (functions pick
  up the injected value automatically). If the browser key changes, update `VITE_SUPABASE_ANON_KEY` and
  re-run the deploy workflow.
- **Backups:** see `05-backup-and-recovery.md`.
