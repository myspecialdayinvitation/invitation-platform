# 06 — Security and privacy

Threat model, controls and their limits, scan results, and the Philippine Data Privacy Act (RA 10173)
position of the platform. Every control below was checked against the code (file references given) and, for
database objects, against the live **local** Supabase stack built from the migrations (`pg_policies`,
`has_function_privilege`, `storage.buckets`). Hosted-dashboard settings cannot be read from the repository;
where that matters it is stated.

> **Scope note.** This is an engineering document, not legal advice. The RA 10173 section summarises the
> obligations that the platform's design touches; have a Philippine privacy practitioner review it before
> relying on it.

---

## 1. System overview

```
Guest browser ──HTTPS──▶ GitHub Pages (static SPA, CSP meta tag)
     │
     ├─ REST (anon/publishable key) ──▶ Supabase PostgREST ──▶ Postgres (RLS on every table)
     ├─ submit-rsvp Edge Function ──▶ service-role-only SECURITY DEFINER functions
     └─ public object URLs ─────────▶ Storage bucket "media" (public read)

Admin browser ──▶ same SPA ──▶ Supabase Auth (email+password, sign-up disabled) ──▶ REST/Storage as `authenticated`
                           └──▶ trigger-publish Edge Function ──▶ GitHub API (repository_dispatch)
GitHub Actions ──(anon key)──▶ REST: pre-render public invitations; keep-alive ping
```

## 2. Threat model

### 2.1 Assets

| Asset                                                                                                              | Sensitivity                                                                                                                     | Where                                                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Guest personal data: names, email, mobile, companions, meal, **dietary needs**, requests, messages, custom answers | Personal information; dietary needs can reveal health/religion → may be **sensitive personal information** under RA 10173 §3(l) | `guests`, `rsvp_responses`, `wishes`, `notifications`, `audit_logs` (summaries/diffs) |
| Guest codes (personal links `?g=CODE`)                                                                             | Bearer secrets for private invitations                                                                                          | `guests.code`                                                                         |
| Private invitation content (names, venue, dates, photos)                                                           | Personal information of hosts/celebrants (often minors for birthdays)                                                           | invitation tables, `media` bucket                                                     |
| Admin accounts and sessions                                                                                        | Full control of all data                                                                                                        | Supabase Auth                                                                         |
| Service-role key, `RSVP_IP_SALT`, `RESEND_API_KEY`, `GITHUB_DISPATCH_TOKEN`                                        | Secrets                                                                                                                         | Edge Function runtime only                                                            |
| Salted IP / device hashes                                                                                          | Pseudonymous identifiers                                                                                                        | `rsvp_responses.ip_hash/device_hash`, `wishes.ip_hash`, `rsvp_rate_events.bucket`     |
| Downloaded backup files                                                                                            | Contain guests, RSVPs, `profiles`, `audit_logs`                                                                                 | admin's device (`src/features/backup/format.ts`)                                      |

### 2.2 Actors

- **Anonymous internet user / bot** — can call PostgREST with the public key, the `submit-rsvp` function, and
  fetch any public storage URL. Goals: scrape guest data, spam RSVPs/wishes, guess guest codes, enumerate
  private invitations, deface.
- **Invited guest** — holds one guest code; may try to read other guests' data or exceed seat limits.
- **Malicious website** — tries to frame the admin (clickjacking), CSRF, or call functions cross-origin.
- **Compromised admin credential / device** — full data access; the main residual risk.
- **Supply chain** — npm dependencies, GitHub Actions, Supabase/GitHub/Resend as processors.
- **Repository reader** — the repo is **public**; anything committed is disclosed.

### 2.3 Entry points

| Entry point                                 | Auth                       | Controls                                                                                           |
| ------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------- |
| PostgREST `/rest/v1/*`                      | anon or admin JWT          | RLS (§4), explicit grants (`20261229000500_api_grants.sql`)                                        |
| RPCs `/rest/v1/rpc/*`                       | anon/admin                 | `SECURITY DEFINER` functions check `is_admin()`; guest-facing cores are `service_role`-only (§4.3) |
| `functions/v1/submit-rsvp`                  | none (`verify_jwt=false`)  | origin allow-list, zod, size cap, honeypot, fill time, rate limits, DB-side business rules (§5–6)  |
| `functions/v1/trigger-publish`              | admin JWT verified in code | `auth.getUser` + `is_admin()`, origin allow-list, 2 KB body cap, 120 s debounce                    |
| Supabase Auth `/auth/v1/*`                  | —                          | sign-up disabled, password ≥ 10, Supabase auth rate limits                                         |
| Storage `/storage/v1/object/public/media/*` | none                       | read-only; unguessable keys (§7); writes admin-only                                                |
| GitHub Pages static files                   | none                       | CSP meta, no inline scripts (§8)                                                                   |

---

## 3. Authentication and sessions

| Control                     | Value                                                                                                                                                                                                | Source                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Sign-up                     | **disabled**; anonymous sign-ins disabled                                                                                                                                                            | `supabase/config.jsonc` `auth.enable_signup: false`             |
| Role assignment             | `handle_new_user()` trigger: only `myspecialday.invitation@gmail.com` → `super_admin`; everyone else `viewer`                                                                                        | migrations                                                      |
| Admin check                 | `public.is_admin()` (active `super_admin`/`admin` profile) used by every RLS policy and admin RPC                                                                                                    | migrations                                                      |
| Password policy             | minimum length **10**, no character-class requirement                                                                                                                                                | `auth.minimum_password_length: 10`, `password_requirements: ""` |
| Access-token (JWT) lifetime | **3600 s**                                                                                                                                                                                           | `auth.jwt_expiry: 3600`                                         |
| Refresh tokens              | **rotation on**, reuse interval 10 s (reuse of an old token outside the window revokes the session family)                                                                                           | `enable_refresh_token_rotation: true`                           |
| "Sign out on all devices"   | _Settings → Sessions & sign-in_ → confirm → `supabase.auth.signOut({ scope: 'global' })`: revokes every refresh token of the user. Other devices keep a valid access token until it expires (≤ 1 h). | `src/features/privacy/PrivacySettings.tsx` (`SessionCard`)      |
| Password reset / invite     | lands on `/admin/reset-password`; redirect allow-list restricts targets                                                                                                                              | `README.md`, Auth URL config                                    |
| Email change                | double confirmation                                                                                                                                                                                  | `auth.email.double_confirm_changes: true`                       |

> [!IMPORTANT]
> The values above are from `supabase/config.jsonc`, which governs the **local** stack. The **hosted** project
> was checked through the Management API on 2026-12-29: sign-ups disabled, anonymous sign-ins disabled,
> password minimum length 10 with lower/upper/digit required, JWT expiry 3600 s, refresh-token rotation on
> (reuse interval 10 s), Site URL and redirect allow-list limited to the GitHub Pages site, TOTP enrolment
> allowed (no MFA UI in the app), leaked-password (HIBP) check off, session time-box/inactivity timeout off
> (paid features).

Not present: MFA, CAPTCHA on login, session time-box / inactivity timeout, leaked-password checks — see §10.

---

## 4. Authorization — Row Level Security

All 20 tables in `public` have RLS **enabled** (verified via `pg_class.relrowsecurity`). No table has a
policy granting `anon` write access. Summary of the effective policies:

| Table                                                                                                            | Admin (`authenticated` + `is_admin()`)                  | Anonymous / non-admin                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `invitations`                                                                                                    | all                                                     | SELECT only where `status='published' AND visibility='public' AND deleted_at IS NULL`                  |
| `event_details`, `theme_settings`, `program_items`, `rsvp_settings`, `media_usages`                              | all                                                     | SELECT where `is_invitation_public(invitation_id)`                                                     |
| `invitation_sections`                                                                                            | all                                                     | SELECT where `is_visible AND is_invitation_public(invitation_id)`                                      |
| `media_files`                                                                                                    | all                                                     | SELECT where `is_media_public(id)` (used by a published public invitation's sections or program items) |
| `wishes`                                                                                                         | all                                                     | SELECT where `status='approved' AND is_invitation_public(invitation_id)`                               |
| `guests`, `rsvp_responses`, `notifications`, `event_categories`, `templates`, `section_snippets`, `app_settings` | all                                                     | **none**                                                                                               |
| `audit_logs`                                                                                                     | SELECT only (immutable: trigger `audit_logs_immutable`) | none                                                                                                   |
| `site_rebuild_requests`                                                                                          | SELECT                                                  | none (written by `trigger-publish` with the service role)                                              |
| `profiles`                                                                                                       | SELECT all, UPDATE                                      | a signed-in user may read **their own** row only                                                       |
| `rsvp_rate_events`                                                                                               | none                                                    | none (service role only)                                                                               |

`is_invitation_public()` / `is_media_public()` are `SECURITY DEFINER`, `search_path=''`, and test exactly
_published + public + not deleted_. Migration `20261229001000_sharing_privacy_wishes.sql` replaced the
earlier "published" policy so **private invitations are no longer readable through REST at all**, even by
slug.

### 4.1 Private invitations

A private invitation's content is served only by `submit-rsvp` action `invitation` →
`get_invitation_for_guest_core(slug, code)` (executable by `service_role` only). It returns:

- `NOT_FOUND` unless the invitation is published and not deleted;
- for `visibility='private'`: `CODE_REQUIRED` without a code, `INVALID_CODE` unless a guest **of that
  invitation** has that code;
- otherwise visible sections, details, theme, RSVP settings, program, up to 100 approved wishes, and the
  guest's **name only**.

Residual: `NOT_FOUND` vs `CODE_REQUIRED` reveals whether a private invitation exists at a given slug (not its
content). The pre-render step only reads public invitations, so private ones get the generic preview.

### 4.2 Storage

Bucket `media`: `public = true`, `file_size_limit = 52428800` (50 MiB), `allowed_mime_types =
{image/jpeg, image/png, image/webp, image/gif, image/avif, video/mp4, video/webm, video/quicktime,
audio/mpeg, audio/mp4, audio/ogg, audio/wav}` (verified in `storage.buckets`). Policies on
`storage.objects`: SELECT/INSERT/UPDATE for admins only; DELETE for admins only **and** only when no
`media_files` row references the object (protected delete). "Public" means objects are downloadable by URL;
listing the bucket requires the admin SELECT policy.

### 4.3 Functions

Verified with `has_function_privilege`:

- **service_role only:** `rsvp_submit_core`, `rsvp_lookup_core`, `rsvp_rate_hit`,
  `get_invitation_for_guest_core`, `wish_submit_core`, `restore_backup_table`, `handle_new_user`, and the
  audit/notify trigger functions.
- **authenticated, with an internal `is_admin()` check (raise 42501 otherwise):** `erase_guest_data`,
  `purge_guest_pii`, `restore_backup`, `dashboard_stats`, `duplicate_invitation`, `clear_test_rsvps`,
  `lookup_test_rsvp`, `submit_test_rsvp`, `rsvp_stats`.
- **anon executable:** only `is_admin`, `is_invitation_public`, `is_media_public` (booleans; needed by RLS)
  and trigger functions (not callable as RPC).

---

## 5. Public RSVP endpoint (`submit-rsvp`)

Order of checks in `supabase/functions/submit-rsvp/handler.ts`:

1. `OPTIONS` → CORS headers; non-`POST` → 400.
2. **Origin check:** a request _with_ an `Origin` header not in the allow-list → `403`. (Requests without
   `Origin`, e.g. curl, pass — CORS is a browser control, not authentication; the following limits are what
   stop scripts.)
3. Body ≤ 32 000 chars, valid JSON, **zod** discriminated union (`requestSchema`) — unknown actions/shapes → 400.
4. `config` action requires an admin bearer token (`is_admin()` as the caller).
5. `RSVP_IP_SALT` missing → `503 NOT_CONFIGURED` (fails closed).
6. `ipHash = sha256(salt|ip|<client ip>)`; raw IPs are never stored.
7. **Rate limits** (below).
8. Action-specific logic; bot checks for `submit` and `wish`; business rules in the database.

### 5.1 Rate limits (exact values from code)

| Layer                                                     | Key                                             | Limit                                                                                    | Source                               |
| --------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ |
| In-memory burst (per isolate, max 5 000 keys)             | IP hash                                         | **6 requests / 10 s** (override `RSVP_BURST_LIMIT`, local only) → 429, `Retry-After: 10` | `createHandler`, `MemoryRateLimiter` |
| Postgres sliding window `rsvp_rate_hit` (advisory-locked) | `submit:<ip>:<slug>`                            | **8 / 10 min**                                                                           | `DB_LIMITS.submit`                   |
| 〃                                                        | `lookup:<ip>:<slug>`                            | **30 / 10 min**                                                                          | `DB_LIMITS.lookup`                   |
| 〃                                                        | `invitation:<ip>:<slug>`                        | **60 / 10 min** (generous: a venue may share one IP)                                     | `DB_LIMITS.invitation`               |
| 〃                                                        | `wish:<ip>:<slug>`                              | **5 / 10 min**                                                                           | `DB_LIMITS.wish`                     |
| 〃                                                        | `ip:<ip>` (all actions **except** `invitation`) | **60 / hour**                                                                            | `DB_LIMITS.ipHourly`                 |

Rate-event rows older than one day are pruned opportunistically (2 % of calls). The burst limiter is
per-isolate, so with several warm isolates the effective burst can be higher; the Postgres windows are
global. The client IP is taken from `cf-connecting-ip`, then `x-forwarded-for`, then `x-real-ip`
(`clientIp()`); whether a client can influence these headers depends on Supabase's edge proxy and was **not
verified** — if it can, per-IP limits can be evaded.

### 5.2 Bot checks

- **Honeypot** field `website`: if non-empty, `submit` returns a fake `{ok:true}` and `wish` a fake
  `{status:'pending'}`; nothing is stored.
- **Minimum fill time:** `MIN_FILL_MS = 2500` — `now - started_at < 2.5 s` → `429 TOO_FAST`. (`started_at` is
  client-supplied, so this only stops naive bots.)
- Wishes are stored `pending` and appear publicly only after an admin approves them.

### 5.3 Input handling

- **Edge:** zod schemas; `sanitizeText()` trims, normalises newlines, strips C0/C1 control characters,
  zero-width and bidi-override characters (`U+200B–200F`, `U+2028–202E`, `U+2066–2069`, `U+FEFF`) and caps
  length (name 200, email 200, phone 30, companion 120 × max 49, meal 200, dietary 500, requests/message
  2000, max 20 answers × 500; wish name 80 / message 500). Slugs `^[a-z0-9]+(-[a-z0-9]+)*$` ≤ 80, guest codes
  `^[A-Za-z0-9]{4,16}$`, device tokens `^[A-Za-z0-9_-]{16,128}$`.
- **Database:** `rsvp_submit_core()` is the authority — published, RSVP enabled, deadline, guest code
  required, seat limits (`TOO_MANY`), required answers, consent, duplicate handling (same code / email /
  phone / device ⇒ update). CHECK constraints on tables (e.g. `guests_email_check`, `guests_phone_check`,
  `guests_code_check ^[A-Z0-9]{4,16}$`, length checks).
- **Output:** React escapes all interpolated text. `grep -rn dangerouslySetInnerHTML src` → **no matches**;
  the only `innerHTML` in `src/` is a read in a unit test. Pre-rendered OG pages escape every value
  (`escapeHtml` in `src/features/sharing/og.ts`) and accept only `https://` image URLs.
- **Errors:** generic codes and messages (`ERROR_MESSAGES`), database errors are logged, not returned.

### 5.4 Guest codes

Default codes: 8 characters from the 31-character alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O, 1/I/L)
— `src/features/guests/codes.ts` (rejection sampling, uniform) and `public.generate_guest_code()` (uses
`gen_random_bytes` with `% 31`, a negligible modulo bias).

- Keyspace: 31⁸ = **852,891,037,441 ≈ 8.5 × 10¹¹** (≈ 39.6 bits).
- Fastest online oracle is the `invitation` action: 60 guesses / 10 min per IP + slug = 360 / h. Against an
  invitation with 300 guests, one IP has p ≈ 300 / 8.5 × 10¹¹ per guess ≈ 1.1 × 10⁻³ per **year** of
  continuous guessing; a 1 000-IP botnet ≈ 1 hit per year. Acceptable for event invitations, not for
  high-value secrets.
- Caveat: the database accepts **manually entered** codes of 4–16 `[A-Z0-9]` characters (CSV import / manual
  edit). A 4-character code has only ~1.7 × 10⁶ combinations — guessable. Keep generated codes.
- Codes travel in URLs (`?g=CODE`): they can end up in browser history, screenshots and chat apps. The
  referrer policy (§8) keeps the query string from being sent to other origins.

---

## 6. Admin-only Edge Function (`trigger-publish`)

`verify_jwt=false` at the gateway, verification in code: `Authorization` required → `auth.getUser(token)` →
`rpc('is_admin')` as that user → else `403`. Body ≤ 2 000 chars; `slug` regex-checked; `reason` from a fixed
set. At most one GitHub dispatch per **120 s** (`DEBOUNCE_SECONDS`); every request (dispatched / debounced /
not_configured / failed) is logged in `site_rebuild_requests`. `GITHUB_DISPATCH_TOKEN` should be a
fine-grained token scoped to this one repository with _Contents: read and write_ — a leak would let an
attacker push to the repo, so scope and expiry matter.

---

## 7. Media and storage privacy

- **Upload validation:** file type is sniffed from magic bytes (`src/features/media/validation.ts`), not the
  extension; raw photos ≤ 15 MB, videos ≤ 50 MB (`MEDIA_LIMITS`); the bucket enforces 50 MiB and the MIME
  allow-list server-side.
- **EXIF/GPS stripping:** photos are decoded in the browser (orientation applied) and **re-encoded** to WebP
  (≤ 2400 px, q 0.85) plus an 800 px thumbnail (`src/features/media/processing.ts`). Canvas re-encoding
  writes no EXIF, so GPS/camera metadata is removed.
  - **Not stripped:** animated **GIFs** are stored as uploaded (GIF has no EXIF block); **videos are uploaded
    as-is — MP4/MOV files from phones commonly contain GPS location in their metadata.** There is no
    server-side processing. Advise admins to strip location from videos before uploading.
  - Stripping happens in the admin's browser; a file uploaded through any other client (e.g. the Storage
    dashboard) is not processed.
- **Public-but-unguessable URLs:** the bucket is public. Object keys contain a random `crypto.randomUUID()`
  (122 random bits), so URLs cannot be guessed or listed, **but anyone who has the exact URL can download the
  file — including images of private invitations** (e.g. forwarded links, cached previews, a guest copying an
  image address). There is no signed-URL expiry. Do not upload images that must stay confidential.
- Deleting an invitation does not delete files still referenced elsewhere; unreferenced files are removed
  from the Media library (protected delete, §4.2).

---

## 8. Browser-side hardening

### 8.1 Content-Security-Policy

GitHub Pages cannot send custom HTTP headers, so `vite.config.ts` injects a `<meta http-equiv>` CSP at build
time (`cspPlugin`, build only). With `VITE_SUPABASE_URL=https://<ref>.supabase.co` the policy is:

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com data:;
img-src 'self' data: blob: https:;
media-src 'self' blob: https:;
connect-src 'self' https://<ref>.supabase.co wss://<ref>.supabase.co https://api.github.com;
frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://maps.google.com https://www.google.com;
worker-src 'self' blob:;
object-src 'none';
base-uri 'self';
form-action 'self';
upgrade-insecure-requests
```

- Scripts are same-origin only; no inline scripts (the SPA-redirect helpers are external files
  `public/spa-404.js` / `public/spa-restore.js`). The deploy workflow fails if the CSP meta is missing or an
  inline `<script>` appears in `index.html`/`404.html`.
- `style-src 'unsafe-inline'` (theme styles) and `img-src/media-src https:` (admins may paste external image
  or music URLs) are deliberate relaxations. `api.github.com` is used for the deploy-status widget.
- **Not possible via meta:** `frame-ancestors`, `report-uri`/`report-to`, `sandbox`. Together with no
  `X-Frame-Options` header (Pages cannot send it) this means **the site — including `/admin` — can be framed
  by another website; clickjacking is not mitigated.** There is no JavaScript frame-busting in `src/`.
  Mitigations would require a proxy/CDN in front of Pages (e.g. a custom domain behind a CDN that adds
  `Content-Security-Policy: frame-ancestors 'none'`).
- Other headers Pages controls itself (HSTS on `github.io`, etc.) are outside the app's control.

### 8.2 Other

- **Referrer policy:** `<meta name="referrer" content="strict-origin-when-cross-origin">` in `index.html` and
  `public/404.html` — cross-origin requests get only the origin, never the path or `?g=` code.
- `<meta name="robots" content="noindex, nofollow">` on the shell and 404 page.
- **External links:** every `target="_blank"` in `src/` carries `rel="noopener noreferrer"`, and
  `window.open` calls pass `'noopener'` / `'noopener,noreferrer'` (checked by grep).
- Embeds: YouTube via `youtube-nocookie.com`, Vimeo with `dnt=1`, never autoplay with sound
  (`src/lib/links.ts`).
- Sessions are stored by supabase-js in `localStorage`; with `script-src 'self'` an XSS would still be the
  main path to token theft, hence the emphasis on no HTML injection.

---

## 9. Secrets and supply chain

**Policy** (`README.md`): the repo is public; never commit `.env*` (except `.env.example`), service-role
keys, database passwords, or email/API keys. `.gitignore` covers `.env`, `.env.*`, `*.local`,
`supabase/functions/.env`, `supabase/.temp`. The only Supabase values in the build are the URL and the
publishable key (repository _variables_); RLS is what protects data. Management-API scripts read
`SUPABASE_ACCESS_TOKEN` from the environment only.

**Scan results (run 2026-12-29, this checkout):**

| Check                                                                                                 | Result                                                                         |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `git rev-list --count HEAD`                                                                           | **27** commits on `main` (29 across all refs incl. `legacy-static-invitation`) |
| gitleaks v8.30.1, `detect` on full git history (`docker run zricethezav/gitleaks detect -s /repo`)    | **29 commits scanned, no leaks found**                                         |
| gitleaks `--no-git` on the working tree (tracked + untracked, excluding `node_modules`/ignored files) | **no leaks found**                                                             |
| `npm audit --omit=dev`                                                                                | **found 0 vulnerabilities**                                                    |
| `npm audit` (incl. dev)                                                                               | **found 0 vulnerabilities**                                                    |

These are point-in-time results; re-run before releases. No automated secret scanning or Dependabot
configuration exists in the repo (`.github/` contains only the two workflows); consider enabling GitHub
secret scanning / push protection and Dependabot alerts in repository settings.

Actions are pinned to major versions (`actions/checkout@v7`, `setup-node@v7`, `configure-pages@v6`,
`upload-pages-artifact@v5`, `deploy-pages@v5`), not commit SHAs.

---

## 10. Known limitations and gaps (honest list)

| Gap                                                    | Status                 | Notes                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MFA**                                                | Not built              | No enrolment/challenge UI, no AAL2 enforcement in RLS. Local config has TOTP `enroll_enabled: false`, `verify_enabled: false`. On hosted Supabase, TOTP MFA is free and enabled by default (Supabase docs), so it could be added in the app without a plan change; phone MFA is a paid add-on. |
| Leaked-password (HaveIBeenPwned) protection            | Off                    | Supabase: "available on the Pro Plan and above". The project is on the Free plan (keep-alive workflow exists for free-tier pausing).                                                                                                                                                           |
| Session time-box / inactivity timeout / single session | Off                    | Supabase: Pro Plan and above. Today sessions last until sign-out, refresh-token revocation or non-use.                                                                                                                                                                                         |
| CAPTCHA (login or RSVP)                                | Not configured         | Login relies on Supabase auth rate limits; RSVP on §5 controls.                                                                                                                                                                                                                                |
| Clickjacking                                           | Not mitigated          | §8.1 — needs response headers GitHub Pages cannot send.                                                                                                                                                                                                                                        |
| Video / GIF metadata                                   | Not stripped           | §7.                                                                                                                                                                                                                                                                                            |
| Private-invitation images                              | Reachable by exact URL | §7.                                                                                                                                                                                                                                                                                            |
| Slug existence of private invitations                  | Disclosed              | §4.1.                                                                                                                                                                                                                                                                                          |
| Short manual guest codes                               | Allowed (≥ 4 chars)    | §5.4.                                                                                                                                                                                                                                                                                          |
| Client-IP header trust                                 | Unverified             | §5.1.                                                                                                                                                                                                                                                                                          |
| Automatic retention                                    | Not automatic          | Purge is admin-triggered (§11.4); there is no pg_cron job.                                                                                                                                                                                                                                     |
| Audit of admin reads                                   | Not logged             | `audit_logs` records changes, not who viewed guest data.                                                                                                                                                                                                                                       |
| Admin compromise                                       | Full data access       | Use a unique strong password, a password manager, sign out everywhere after using shared devices.                                                                                                                                                                                              |

---

## 11. RA 10173 — Data Privacy Act of 2012 (Philippines)

### 11.1 Roles

- The platform operator (**My Special Day**, contact `myspecialday.invitation@gmail.com`) collects guest data
  on behalf of event hosts. Depending on the contract with hosts it acts as personal information controller
  (PIC) or processor (PIP) — the privacy notice presents My Special Day as the handler "on behalf of the
  hosts". Settle this in the host agreement.
- Sub-processors: **Supabase** (database, auth, storage, functions), **GitHub** (static hosting, CI; holds no
  guest data except what is in public invitations), **Resend** (only if email is configured: recipient
  address + RSVP summary).

### 11.2 Lawful basis and consent

- The RSVP form requires a **consent** checkbox linking to the privacy notice (client validation in
  `src/features/rsvp/model.ts`; `consent: z.boolean()` at the edge; `rsvp_submit_core()` rejects missing
  consent with `CONSENT_REQUIRED`). The per-invitation privacy text is configurable
  (`rsvp_settings.privacy_notice`).
- Data minimisation: email, phone, meal, dietary, requests and message fields are collected only when the
  host enables them (`rsvp_settings.collect_*`).
- If hosts ask about dietary needs, that may be health information (sensitive personal information); consent
  must be specific and the purpose limited to catering.

### 11.3 Transparency — privacy notice

Public page `/privacy` (`src/pages/public/PrivacyPage.tsx`, "Last updated: December 2026") states: who
handles data, what is collected (incl. salted IP/device hashes, "never store your raw IP"), purposes, who can
see it, hosting location ("Supabase, servers in Tokyo, Japan"), retention (~90 days after the event via the
retention tool), data-subject rights and the NPC complaint route. Keep it in sync with reality (region,
processors, retention default).

### 11.4 Retention

_Settings → Data retention_ (`RetentionCard`) calls `purge_guest_pii(days, dry_run)`; default **90** days,
allowed 0–3650. It always previews first. For invitations whose event ended more than N days ago it
anonymises guests (`'Removed guest'`, clears email/phone/notes/table/seat/group), anonymises RSVP responses
(clears contact data, companions, meal, dietary, requests, message, answers, `ip_hash`, `device_hash`),
deletes wishes, redacts related `audit_logs` summaries/diffs and notifications, stamps
`invitations.guest_data_purged_at`, and logs the purge. **It is manual** — someone must run it periodically.
Rate-limit buckets (`rsvp_rate_events`, contain only salted hashes) are pruned after ~1 day. Downloaded backup
files are outside the system; the notice says they follow the same rule, which depends on the admin deleting
old files.

### 11.5 Access, portability, correction

There is no guest self-service portal. Requests go to the privacy contact; the admin can find the guest
(guest list / responses search), export CSV (Excel-compatible) from the guest list / responses, and edit
records. Verify the requester's identity (e.g. reply from the email on record) before disclosing.

### 11.6 Erasure / blocking

`erase_guest_data(p_guest_id | p_response_id)` (admin only) deletes the guest, their RSVP responses and
wishes, and redacts matching `audit_logs` and `notifications`. Deleted data still exists in any **backup
file** downloaded earlier and, for up to the provider's retention window, in Supabase's internal backups
(Free plan: none downloadable — see `05-backup-and-recovery.md`). Do not restore an erased person from a
backup.

### 11.7 Security of processing

The technical measures in §§3–9 (RLS, least-privilege functions, TLS everywhere — Supabase and Pages are
HTTPS-only with HSTS, salted hashing instead of raw IPs, audit log, retention tooling). Organisational
measures (access policy, privacy manual, staff training, incident procedure) are **not** in the repository
and must exist on paper.

### 11.8 Breach notification

Under RA 10173 §20(f) and **NPC Circular 16-03** (Personal Data Breach Management), when sensitive personal
information or information that may enable identity fraud is reasonably believed to have been acquired by an
unauthorised person and there is a real risk of serious harm, the PIC must notify the **NPC and the affected
data subjects within 72 hours** of knowledge of (or reasonable belief in) the breach, with a full report
generally within 5 days; NPC notifications are filed through its Data Breach Notification Management System.
Security incidents must be documented and summarised in an annual report to the NPC. Practical triggers here:
a leaked service-role key, a compromised admin account, an RLS regression exposing `guests`/`rsvp_responses`.
First steps: revoke sessions (_Sign out on all devices_), rotate keys/secrets, change the admin password,
preserve logs (Supabase logs are short-lived on Free), assess scope via `audit_logs`.

### 11.9 Data location and cross-border transfer

The database region was verified through the Supabase Management API on 2026-12-29: **`ap-northeast-1`
(Tokyo, Japan)**, matching the privacy notice. (Response headers such as `x-sb-edge-region` describe where an Edge Function invocation ran — this
check from a US host showed `us-east-2` — not where the database lives.) Either way, guest data is processed
**outside the Philippines**, and Edge Functions may execute in the region nearest the caller. RA 10173 §21
keeps the PIC accountable for data transferred to third parties abroad: use contractual safeguards (Supabase
DPA), disclose the location in the notice (done), and keep the sub-processor list current.

### 11.10 DPO and NPC registration

- **DPO:** the DPA's IRR (§26) and NPC Advisory 2017-01 require every PIC/PIP to designate a Data Protection
  Officer (an individual PIC is a de facto DPO); its contact details should appear in the privacy notice.
  The current notice gives a general contact email but **does not name a DPO**.
- **Registration — NPC Circular 2022-04, §5:** mandatory registration of data processing systems (and the
  DPO) applies to a PIC/PIP that **employs 250 or more persons**, **processes sensitive personal information
  of 1,000 or more individuals**, or whose processing is **likely to pose a risk to the rights and freedoms
  of data subjects**; automated decision-making must also be notified. A small operator below these
  thresholds may register voluntarily. If hosts routinely collect dietary/health data, count those
  individuals across all events against the 1,000 threshold.

---

## 12. Re-verification commands

```bash
# RLS and function privileges (local stack built from the migrations)
docker exec supabase_db_invitation-platform psql -U postgres -d postgres -c \
  "select tablename, policyname, cmd, roles, qual from pg_policies where schemaname in ('public','storage') order by 1,2;"
docker exec supabase_db_invitation-platform psql -U postgres -d postgres -c \
  "select p.proname, has_function_privilege('anon', p.oid, 'execute') anon from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1;"
npm run test:db                      # pgTAP RLS / integrity tests

# Front-end
grep -rn dangerouslySetInnerHTML src  # expect no output
grep -rn -A1 '_blank' src            # expect rel="noopener noreferrer" / 'noopener'

# Secrets and dependencies
docker run --rm -v "$PWD":/repo:ro zricethezav/gitleaks:latest detect -s /repo --redact
npm audit --omit=dev && npm audit
```
