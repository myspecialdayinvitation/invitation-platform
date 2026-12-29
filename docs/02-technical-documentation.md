# Technical documentation

Audience: developers and maintainers. Everything here was checked against the code in this repository
(working tree of 2026-12-29). Where something is **not** built or **not** configured, this document says so.

> **Working-tree note.** At the time of writing, a large part of the M7/M8 work (sharing, link previews,
> `trigger-publish`, private-invitation hardening, wishes, privacy tools, backup/restore and their migrations
> `20261229001000_*` / `20261229001100_*`) is present in the working tree but **not yet committed**. It is therefore
> not necessarily deployed to GitHub Pages or to the remote Supabase project. Check `git status` and the
> deployed Edge Function list before you assume production matches this document.

---

## 1. Architecture

There is no application server. The site is a static single-page app on **GitHub Pages**; all data, auth, file
storage and the two server-side functions live in **Supabase**.

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA (Vite build)"]
  end
  subgraph GH["GitHub"]
    Pages["GitHub Pages: static files, base /invitation-platform/"]
    Actions["Actions: deploy.yml (push, cron */30, repository_dispatch, manual)"]
  end
  subgraph SB["Supabase"]
    Auth["Auth (email + password, sign-up disabled)"]
    REST["PostgREST + RLS"]
    Storage["Storage bucket 'media' (public read)"]
    FnRsvp["Edge Function submit-rsvp"]
    FnPub["Edge Function trigger-publish"]
    DB[("Postgres")]
  end
  Resend["Resend API (optional)"]
  GHAPI["GitHub REST API"]

  SPA -->|"anon key / user JWT"| REST
  SPA --> Auth
  SPA --> Storage
  SPA -->|"public: lookup, submit, invitation, wish; admin: config"| FnRsvp
  SPA -->|"admin JWT"| FnPub
  SPA -->|"read-only: last workflow run"| GHAPI
  REST --> DB
  FnRsvp -->|"service_role RPCs"| DB
  FnRsvp -.->|"only if RESEND_API_KEY + RSVP_EMAIL_FROM"| Resend
  FnPub --> DB
  FnPub -.->|"only if GITHUB_DISPATCH_TOKEN"| GHAPI
  GHAPI -.->|"repository_dispatch: publish"| Actions
  Actions -->|"build + prerender + deploy"| Pages
  Pages --> SPA
```

Key properties:

- **Static hosting.** `vite.config.ts` sets `base: '/invitation-platform/'`; the router uses the same basename
  (`createBrowserRouter(routes, { basename })` in [`src/routes.tsx`](../src/routes.tsx)).
- **Public anon key in the bundle** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, injected from repository
  _variables_ in the workflow). It is public by design; Row Level Security (RLS) and function grants protect data.
- **Secrets never reach the front end.** The service-role key, `RSVP_IP_SALT`, `RESEND_API_KEY`,
  `GITHUB_DISPATCH_TOKEN` exist only as Edge Function secrets/environment.
- **Both Edge Functions run with `verify_jwt = false`** (see `supabase/config.jsonc` and
  `scripts/deploy-function.sh`). `submit-rsvp` is public by design; `trigger-publish` verifies the admin itself.
- The whole site sends `<meta name="robots" content="noindex, nofollow">` (in `index.html`).

## 2. Folder layout

```
.github/workflows/  deploy.yml (Pages build/deploy), keepalive.yml (pings Supabase twice a week)
docs/               this documentation
e2e/                Playwright specs (local Supabase only) + support/ (global setup, auth helpers)
e2e-live/           read-only smoke test against the deployed site (playwright.live.config.ts)
public/             404.html, spa-404.js, spa-restore.js, favicon.svg, og/<ornament>.jpg defaults
scripts/            prerender-invitations.ts, generate-og-defaults.mjs, generate-seed.ts,
                    create-dev-admin.sh, test-db.sh, deploy-function.sh, apply-remote-migration.sh
src/
  auth/             AuthProvider, AuthContext (computeIsAdmin, ADMIN_ROLES), RequireAdmin
  components/       UI primitives (ui/*), RouteError, ConfigErrorScreen, ActivityItem
  features/
    backup/         backup file format, zip, download + restore cards
    guests/         CSV import/export, guest codes, check-in, RSVP report
    invitations/    render model, useAutosave
    media/          upload validation, client-side processing, picker, crop
    notifications/  bell + context
    privacy/        RetentionCard, SessionCard
    renderer/       InvitationRenderer (shared by preview and public page), sections/, music, opening
    rsvp/           client RSVP model + errors
    sections/       section registry + field DSL
    sharing/        Open Graph helpers (og.ts), QR, share panel, link-preview status
    theme/          theme model (palette, fonts, options), stylesheet loader
  hooks/  layouts/  lib/ (api/*, catalog/*, validation/*, supabase.ts, env.ts, publishHook.ts, time.ts)
  pages/            admin/*, auth/*, public/* (PublicInvitationPage, PrivacyPage, TemplateSamplePage)
supabase/
  migrations/       schema, RLS, functions, storage, grants, builder, guests/RSVP, sharing/privacy, backup
  functions/        submit-rsvp/, trigger-publish/, _shared/ (rsvp.ts, email.ts)
  tests/            pgTAP tests (*.test.sql)
  seed.sql, config.jsonc
```

## 3. Routing

Defined in [`src/routes.tsx`](../src/routes.tsx). Heavy pages are route-level `lazy`, so the public page never
downloads admin code.

| Path                                                              | Page                                | Access                         |
| ----------------------------------------------------------------- | ----------------------------------- | ------------------------------ |
| `/`                                                               | redirect to `/admin`                | –                              |
| `/invite/:slug` (optional `?g=CODE`)                              | `PublicInvitationPage`              | public                         |
| `/privacy`                                                        | `PrivacyPage`                       | public                         |
| `/preview/template/:slug`                                         | `TemplateSamplePage`                | public (sample data)           |
| `/admin/login`, `/admin/forgot-password`, `/admin/reset-password` | auth pages                          | public                         |
| `/admin/**`                                                       | `AdminLayout` inside `RequireAdmin` | active `super_admin` / `admin` |

Nav items that are not `ready` (in `src/layouts/nav.ts`) are routed to a `ComingSoonPage`.

### SPA deep links on GitHub Pages

Pages has no rewrite rules. The rafgraph/spa-github-pages technique is used, split into **external** scripts so the
Content-Security-Policy can forbid inline JavaScript:

1. Unknown path → Pages serves `404.html`, which loads `/invitation-platform/spa-404.js`. It rewrites
   `/invitation-platform/admin/x?y` into `/invitation-platform/?/admin/x&y` (`pathSegmentsToKeep = 1`).
2. `index.html` loads `spa-restore.js` before the app, which turns `?/…` back into the real path with
   `history.replaceState`.

Pre-rendered pages under `dist/invite/<slug>/index.html` (section 10) are real files, so public invitation links
of published public invitations do **not** go through the 404 redirect.

## 4. Data flow

### 4.1 Admin data

The admin SPA talks to PostgREST with the signed-in user's JWT. Every table has RLS; admin policies use
`public.is_admin()` (role `super_admin` or `admin` **and** `status = 'active'`). Multi-table writes go through
`security invoker`/`security definer` RPCs that re-check `is_admin()` (e.g. `save_invitation`, `restore_backup`).

### 4.2 Public invitation page

[`loadPublicInvitation()`](../src/lib/api/publicInvitation.ts):

```mermaid
sequenceDiagram
  participant G as Guest browser
  participant R as PostgREST (anon RLS)
  participant F as submit-rsvp Edge Function
  participant D as Postgres
  G->>R: fetchInvitationBySlug(slug)
  alt published + PUBLIC + not deleted (or signed-in admin preview)
    R-->>G: invitation + children
  else private / missing (RLS returns nothing)
    G->>F: POST {action:"invitation", slug, code}
    F->>F: origin check, zod schema, RSVP_IP_SALT present?
    F->>F: in-memory burst limit (6 req / 10 s per IP hash)
    F->>D: rsvp_rate_hit("invitation:ipHash:slug", 60, 600)
    F->>D: get_invitation_for_guest_core(slug, CODE)
    D-->>F: ok + invitation + guest name + approved wishes, or CODE_REQUIRED / INVALID_CODE / NOT_FOUND
    F-->>G: JSON (no-store)
  end
```

- Anonymous REST can read **only** published, non-deleted, **public** invitations and their children
  (policy `invitations: public read published public`, helper `is_invitation_public()`; media metadata via
  `is_media_public()`), introduced in `20261229001000_sharing_privacy_wishes.sql`.
- **Private** invitation content is returned **only** by `get_invitation_for_guest_core(p_slug, p_code)`, which
  is `security definer` and executable **only by `service_role`** (revoked from `public, anon, authenticated`).
  The only caller is `submit-rsvp`, after rate limiting. For a private invitation, a code that matches a guest of
  that invitation is required.
- The guest code comes from `?g=CODE` (upper-cased; regex `^[A-Za-z0-9]{4,16}$`).
- **Caveat (by design, not hidden):** the Storage bucket `media` is public-read. Image/video files used by a private
  invitation are reachable by anyone who has the exact object URL. Only the invitation _content_ (names, dates,
  sections, guest data) is protected by the code.

### 4.3 RSVP and wishes

All public writes go through `submit-rsvp` (section 8). Business rules (published, deadline, guest code, attendee
limits, duplicates) are enforced in the database functions `rsvp_submit_core`, `rsvp_lookup_core` and
`wish_submit_core` (all `service_role` only). Wishes are stored as `pending` and shown only after an admin
approves them (Wishes page, `/admin/wishes`). Approved wishes of **public** invitations are readable anonymously;
for private invitations they come back with the `invitation` action.

## 5. Authentication and roles

- [`AuthProvider`](../src/auth/AuthProvider.tsx) restores the Supabase session (`getSession` + `onAuthStateChange`),
  loads `profiles(id, email, display_name, role, status)` for the user and exposes `isAdmin`, `signIn`, `signOut`,
  password-recovery mode (`PASSWORD_RECOVERY` / `recovery` / `invite` redirects).
- `computeIsAdmin(profile)` = profile exists, `status === 'active'` and role in `ADMIN_ROLES = ['super_admin', 'admin']`.
- [`RequireAdmin`](../src/auth/RequireAdmin.tsx): loading → spinner; signed out → `/admin/login` (remembers the
  target); profile error → retry screen; signed in but not admin/disabled → "Admin access required".
  This is UX only; **RLS is the real enforcement**.
- Roles (`public.app_role` enum): `super_admin`, `admin`, `editor`, `viewer`. **Only `super_admin` and `admin` have
  any access today.** `editor` and `viewer` exist in the enum (new profiles default to `viewer`) but no policy or UI
  grants them permissions — there is no per-role editing model yet.
- Public sign-up is disabled in Supabase Auth; accounts are created by the owner (`scripts/create-dev-admin.sh`
  locally).
- Settings → "Sign out on all devices" calls `supabase.auth.signOut({ scope: 'global' })`.

## 6. Invitation model, autosave and themes

### 6.1 Autosave

[`useAutosave`](../src/features/invitations/useAutosave.ts): debounced (default **1500 ms**), one request in flight;
edits made during a save are saved right after; snapshots that fail validation are never saved (`status: 'invalid'`).
`flush()` is used by "Save draft", before publishing and before leaving. The wizard also blocks unsaved navigation.

The wizard ([`InvitationWizardPage`](../src/pages/admin/invitations/wizard/InvitationWizardPage.tsx)) saves the whole
payload with the RPC **`save_invitation(p_id uuid, p_data jsonb)`** (`security invoker`, checks `is_admin()`,
refuses invitations in the trash, upserts invitation, event details, theme, RSVP settings, sections and program items
in one transaction, returns the new `updated_at`).

Wizard steps: 1 Occasion · 2 Event info · 3 Design · 4 Content · 5 RSVP · 6 Preview & publish.

### 6.2 Section registry and field DSL

[`src/features/sections/registry.ts`](../src/features/sections/registry.ts) holds one `SectionDef` per section type in
the catalog (`src/lib/catalog/sectionTypes.ts`; 43 types at the time of writing). A module-load check throws if a
catalog type has no definition. Each definition has `label`, `description`, `defaultTitle`, `fields`, optional
`usesEvent` (event data the section reads instead of duplicating it), `singleton`, and
`availability: 'ready' | 'placeholder'` (placeholders render a labelled box in preview and are hidden publicly; at the
time of writing every definition is `ready`).

[`fields.ts`](../src/features/sections/fields.ts) is a small DSL: `text`, `textarea`, `url`, `image`/`video`
(media fields with a `MediaRole` and optional crop aspect), `select`, `boolean`, `number`, `color` (`#RRGGBB`) and
`list` (repeating items of scalar fields). From it:

- `buildContentSchema()` → zod schema per type (cached in `sectionContentSchema()`);
- the wizard renders the edit form (`SectionFieldsForm.tsx`);
- `validateSectionContent()` for saving; `readSectionContent()` for rendering is **lenient** — invalid fields fall back
  to defaults so one bad value never breaks a public page; `defaultSectionContent()` for new sections.

### 6.3 Themes and fonts

[`src/features/theme/model.ts`](../src/features/theme/model.ts): `ThemeSettings` (palette, font pair or advanced
typography, options such as ornament/texture/motion), zod schemas, `normalizeTheme()`, `themeFromTemplate()`,
`resolveFonts()`. Font pairs are defined in [`src/lib/catalog/fontPairs.ts`](../src/lib/catalog/fontPairs.ts)
(15 presets, default `playfair-lato`) and loaded from Google Fonts (`googleFontsUrl()`); `features/theme/fonts.ts`
injects the stylesheet links once per URL. The CSP allows `fonts.googleapis.com` / `fonts.gstatic.com`.

## 7. Renderer (shared preview + public page)

[`InvitationRenderer`](../src/features/renderer/InvitationRenderer.tsx) (`src/features/renderer`) is the single
renderer used by:

- the wizard preview (`PreviewFrame.tsx`, `mode="preview"`, RSVP in test mode),
- the public page (`mode="public"`, live RSVP + wishes clients),
- template thumbnails/galleries (`TemplatePreviewThumb`, `decorative` = no motion, music, maps or iframes).

It maps each visible section's `type` to a component in `renderer/sections/index.ts` (`cover` renders as the opening
screen, `music` drives the floating player), reads content through the registry, applies theme colours with contrast
helpers, honours `prefers-reduced-motion`, and wraps sections in an error boundary. Add-to-calendar buttons
(`sections/Event.tsx`) offer a **Google Calendar link** (`googleCalendarUrl`) and a downloadable **`.ics`** file
(`buildIcs`) — generated in the browser, no Google API involved.

**Never blank.** If an invitation has no visible section that renders on the page (`hasContentSections()` in
`features/invitations/model.ts`; `cover` and `music` do not count), the renderer shows a fallback card built from the
event details (`renderer/Fallback.tsx`) and, in admin previews, the hint "Add sections in step 4". Publishing is
blocked in the wizard (`publishBlockers()`) and in the database (deferred constraint trigger
`invitations_publish_guard`, migration `20261229001200`) without a title, a start date/time and one visible content
section; a live invitation cannot autosave with zero visible sections. "Blank design" always seeds the essentials
(hero, message, date/time, venue + map, countdown, RSVP, footer — `ESSENTIAL_SECTIONS`).

### 7.1 Card & envelope ("stationery") layout

`theme.options.opening = 'stationery'` (the default for all 14 system templates since migration
`20261229001300_stationery_templates`) switches the renderer to `data-layout="stationery"`:

1. **Stage** (`renderer/stationery/Stage.tsx`): textured backdrop → sealed envelope ("Tap to open") → the flap
   lifts, the liner shows and the card slides out and settles on top (~1.25 s; `prefers-reduced-motion` or
   animation "None" = instant). Thumbnails, the wizard side preview and `skipOpening` start open.
2. **Card front** (`stationery/CardFront.tsx`): portrait 5×7 card, paper texture, template frame + ornaments,
   the template's display font pair, names/headline (hero), subline, date/time, venue. Sizes are container units,
   so the same component is the dashboard thumbnail (`stationery/CardThumb.tsx`).
3. **Event page**: the remaining sections as calm blocks in Google Sans (`--inv-font-ui`) with hairline dividers;
   `event_details` + `venue` + `map` merge into one **Details** block (date/time, location, small map,
   Get directions); the hero is replaced by the card; a sticky bottom bar offers **RSVP** and **Add to calendar**.
   The RSVP form is an inline panel on wide screens and a bottom sheet on phones (`stationery/Blocks.tsx`); the form
   stays mounted so a half-filled reply is not lost.

Settings live in `theme_settings.options.stationery` (jsonb, no schema change): `envelopeColor`, `liner`
(10 original SVG patterns in `stationery/patterns.ts`), `linerColor`, `linerInk`, `stamp` + `stampMotif`, `seal`
(wax / sticker / none) + `sealColor`, `backdrop` (paper / linen / solid / pattern) + `backdropColor`, `cardShape`
(rectangle / rounded / scalloped / arch), `cardColor`. Invitations saved earlier get stationery colours derived from
their palette (`stationeryFromPalette()`); their opening style is unchanged. Wizard step 3 has a "Card & envelope"
panel (presets first, "More options" collapsed) with a live thumbnail. All artwork is original CSS/SVG; the
interaction pattern is inspired by paper-stationery sites, no third-party artwork or code is used.

## 8. Edge Function `submit-rsvp`

Files: [`index.ts`](../supabase/functions/submit-rsvp/index.ts) (Deno wiring, service-role client),
[`handler.ts`](../supabase/functions/submit-rsvp/handler.ts) (runtime-independent, unit-tested with Vitest),
[`_shared/rsvp.ts`](../supabase/functions/_shared/rsvp.ts) (zod schemas, sanitising, bot checks, limits, errors),
[`_shared/email.ts`](../supabase/functions/_shared/email.ts) (optional Resend adapter).

Environment: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` (platform-provided);
`RSVP_IP_SALT` (**required** — without it every action except `config` returns `503 NOT_CONFIGURED`, which also
means private invitations cannot be opened); optional `RESEND_API_KEY`, `RSVP_EMAIL_FROM`, `RSVP_ALLOWED_ORIGINS`
(comma-separated extra CORS origins), `RSVP_BURST_LIMIT` (local e2e only).

Request pipeline (POST JSON only, body ≤ 32 000 chars):

1. CORS: allowed origins = `https://myspecialdayinvitation.github.io`, `http://127.0.0.1:5173`,
   `http://localhost:5173`, `http://127.0.0.1:4173` + `RSVP_ALLOWED_ORIGINS`. A request with a foreign `Origin` → 403.
2. `requestSchema` (zod discriminated union on `action`) → otherwise 400.
3. `config` is answered here (admin only, see below).
4. IP hash = `sha256(RSVP_IP_SALT|ip|<client ip>)` — raw IPs are never stored.
5. In-memory burst limit: 6 requests / 10 s per IP hash per isolate.
6. Database sliding windows via `rsvp_rate_hit(bucket, limit, window)`:

| Action       | Bucket `action:ipHash:slug`            | Extra `ip:ipHash` (60 / hour) |
| ------------ | -------------------------------------- | ----------------------------- |
| `submit`     | 8 / 10 min                             | yes                           |
| `lookup`     | 30 / 10 min                            | yes                           |
| `wish`       | 5 / 10 min                             | yes                           |
| `invitation` | 60 / 10 min (a venue may share one IP) | no                            |

Actions:

| Action       | Input                                                      | Behaviour                                                                                                                                                      |
| ------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lookup`     | `slug`, `code?`, `device_token?`                           | `rsvp_lookup_core` → guest info and previous answer (by code or hashed device token).                                                                          |
| `submit`     | form + `started_at` + honeypot `website`                   | Honeypot filled → fake success, nothing stored. Filled in < 2.5 s → `TOO_FAST`. `rsvp_submit_core` creates/updates the response. Then optional emails (below). |
| `config`     | – (admin JWT)                                              | Verifies `is_admin()` with the caller's JWT; returns `{email:{provider:'resend', configured, api_key_set, sender_set}, ip_salt_set}`. Used by Settings.        |
| `invitation` | `slug`, `code?`                                            | `get_invitation_for_guest_core` → invitation, guest name, up to 100 approved wishes.                                                                           |
| `wish`       | `slug`, `code?`, `name`, `message`, `started_at`, honeypot | Same bot checks; `wish_submit_core` stores it as `pending`.                                                                                                    |

Errors are generic codes with fixed messages (`ERROR_STATUS` / `ERROR_MESSAGES`), never data. Emails are sent after a
successful `submit` only, through `EdgeRuntime.waitUntil` so they never delay or fail the RSVP — details in
[07-integrations.md](07-integrations.md).

## 9. Edge Function `trigger-publish`

Files: [`index.ts`](../supabase/functions/trigger-publish/index.ts),
[`handler.ts`](../supabase/functions/trigger-publish/handler.ts). Client: [`src/lib/publishHook.ts`](../src/lib/publishHook.ts).

- `POST {action: 'dispatch' | 'status', slug?, reason?}`; body ≤ 2000 chars; same CORS list as `submit-rsvp`.
- **Admin check server-side:** `auth.getUser(token)` with the caller's JWT, then `rpc('is_admin')` as that user;
  otherwise 403.
- `status` → `{configured, last_dispatch_at, repo}`.
- `dispatch`:
  - no `GITHUB_DISPATCH_TOKEN` → logs `not_configured`, returns `{configured:false, dispatched:false}`; the UI then
    says previews refresh on the ~30-minute schedule. Nothing pretends a rebuild happened.
  - last successful dispatch < **120 s** ago (`DEBOUNCE_SECONDS`, read from `site_rebuild_requests`) → `debounced`.
  - else `POST https://api.github.com/repos/<repo>/dispatches` with `event_type: 'publish'` and
    `client_payload {slug, reason}`; non-2xx → `failed` (502).
- Every request is logged in `public.site_rebuild_requests` (`requested_by, slug, reason, outcome, detail`;
  admins can read, only `service_role` writes).
- `<repo>` = secret `GITHUB_REPOSITORY` or default `myspecialdayinvitation/invitation-platform`.
- Reasons accepted: `publish, unpublish, update, archive, trash, restore, manual` (else `manual`).

The wizard step 6 "Link preview status" card shows the last workflow run (public GitHub API, unauthenticated,
60 requests/hour/IP), whether `/invite/<slug>/index.html` already exists, and **Instant refresh: On / Not set up /
Status unavailable**.

## 10. Build, link-preview pre-rendering and deployment

`.github/workflows/deploy.yml`:

| Trigger                              | Lint + unit tests | Build + prerender + deploy |
| ------------------------------------ | ----------------- | -------------------------- |
| `push` to `main`                     | yes               | yes                        |
| `workflow_dispatch` (manual)         | yes               | yes                        |
| `schedule` `*/30 * * * *`            | **skipped**       | yes                        |
| `repository_dispatch` type `publish` | **skipped**       | yes                        |

Steps: config check (repository variables) → `npm ci` → lint/tests (conditional) → `npm run build`
(`tsc --noEmit && vite build`) → check `dist/404.html` + `dist/index.html` → `node scripts/prerender-invitations.ts dist`
→ security check (CSP meta present; no inline `<script>` with content in `index.html` / `404.html`) → upload + deploy
Pages. Concurrency group `pages`, never cancels a running deploy. GitHub may delay cron runs and **pauses scheduled
workflows after 60 days without repository activity**.

[`scripts/prerender-invitations.ts`](../scripts/prerender-invitations.ts):

- Reads `invitations` with the **anon key** (`status=published`, `visibility=public`, `deleted_at is null`,
  cover/hero sections, up to 2000) — RLS guarantees private invitations are never returned; the script also skips
  any row that is not `public` or has an invalid slug.
- Writes `dist/invite/<slug>/index.html`: the built SPA shell with per-invitation `<title>`, description,
  Open Graph and Twitter tags (`src/features/sharing/og.ts`). Image = cover/hero photo if it is an absolute `https`
  URL, else `og/<ornament>.jpg` for the template ornament, else `og/default.jpg`.
- Rewrites the `<!-- seo:start --> … <!-- seo:end -->` block of `dist/404.html` with **generic** tags
  ("You're invited · My Special Day", `og/default.jpg`) — private and unknown links show no names or details.
- Writes `dist/link-previews.json` `{generated_at, count}`.
- Missing env vars or an unreachable database only emit a warning; the deploy is never blocked.

Default preview images (`public/og/*.jpg`, 1200×630) are generated by
[`scripts/generate-og-defaults.mjs`](../scripts/generate-og-defaults.mjs) with Playwright Chromium against a running
dev server (one per ornament in `DEFAULT_OG_ORNAMENTS` + `default.jpg`). It is a manual step; the images are
committed files, not generated in CI.

### Content-Security-Policy

GitHub Pages cannot send headers, so `vite.config.ts` (`contentSecurityPolicy()` + `cspPlugin`, build only) replaces
`<!-- csp -->` in `index.html` with a `<meta http-equiv="Content-Security-Policy">`:

`default-src 'self'` · `script-src 'self'` (no inline JS) · `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` ·
`font-src 'self' https://fonts.gstatic.com data:` · `img-src 'self' data: blob: https:` · `media-src 'self' blob: https:` ·
`connect-src 'self' <supabase origin> <wss/ws supabase host> https://api.github.com` ·
`frame-src` YouTube (incl. nocookie), Vimeo, Google Maps · `worker-src 'self' blob:` · `object-src 'none'` ·
`base-uri 'self'` · `form-action 'self'` · `upgrade-insecure-requests` (https only).
Limits of the meta approach: no `frame-ancestors`, no reporting.

### Keep-alive

`.github/workflows/keepalive.yml` runs Mondays and Thursdays 03:17 UTC and makes one read-only anon REST request so
the free Supabase project is not paused.

## 11. Media pipeline

- Validation (`features/media/validation.ts`): real type sniffed from magic bytes, not the file name. Accepted:
  JPEG, PNG, WebP, GIF, HEIC/HEIF (images, ≤ 15 MB raw) and MP4, WebM, QuickTime (videos, ≤ 50 MB).
- Processing (`processing.ts`, in the browser): decode with EXIF orientation, resize to longest edge 2400 px
  (quality 0.85) plus an 800 px thumbnail (0.78), encode WebP with JPEG fallback. Re-encoding strips EXIF/GPS.
  Animated GIFs keep the original. Videos are uploaded as-is (no transcoding).
- Upload: XHR to Storage (`/storage/v1/object/media/<path>`) for progress, concurrency 2; row in `media_files`
  (kind, storage key, variants such as thumb/poster, MIME, size, dimensions, caption); each use is a row in
  `media_usages` (role, order, crop, focal point, caption override).
- Bucket `media`: public read, 50 MB per-file limit, MIME allow-list (images, videos, some audio types); insert/update/
  delete only for admins; deleting a file in use by active invitations is blocked.
- Crop / focal point: `CropDialog` (`react-easy-crop`).

## 12. Backup and restore

`src/features/backup`, `src/lib/api/backup.ts`, page `/admin/backup`, migration `20261229001100_backup_restore.sql`.

- **Export** (browser): JSON file `{format: 'invitation-platform-backup', version: 1, tables …}` with every row of the
  restorable tables (`event_categories, templates, section_snippets, media_files, invitations, event_details,
theme_settings, rsvp_settings, invitation_sections, program_items, media_usages, guests, rsvp_responses, wishes`)
  plus `profiles` (id, email, display name, role) and `audit_logs` for reference only (never restored). Optional ZIP
  (`fflate`) that also contains the Storage objects under `media/`; a warning appears above 300 MB.
- **Restore**: `restore_backup(p_data jsonb, p_strategy text, p_dry_run boolean)` — `security definer`, granted to
  `authenticated`, refuses non-admins. Strategies: `skip` ("Only add what is missing", recommended — existing rows
  untouched, deleted ones come back), `overwrite` (existing rows reset to the backup; requires typing `overwrite` in
  the UI) and `copy` (each invitation re-added as a new draft with a `-restored` slug, with guests/RSVPs/wishes; guests
  get new codes so old personal links do not open the copy). A dry run previews counts and conflicts first. ZIP
  restores re-upload missing media files.
- The free Supabase plan has no downloadable automatic backups; the Settings page says so.

## 13. Privacy features (RA 10173)

`src/features/privacy/PrivacySettings.tsx`, `src/lib/api/privacy.ts`, migration `20261229001000_*`:

- **Export one guest's data**: guest row + RSVP responses + wishes as JSON (admin action in Guests & RSVPs).
- **Erase one guest / response**: RPC `erase_guest_data(p_guest_id, p_response_id)`.
- **Retention**: `app_settings.guest_data_retention_days` (default 90). `purge_guest_pii(p_days, p_dry_run)` removes
  names, emails, phones, notes, answers and wishes of events that ended more than N days ago while keeping counts.
  **The purge is manual** (button with dry-run preview) — there is no scheduled job (`pg_cron` is not used).
- The audit log is append-only except for the privacy purge exception defined in the migration.
- RSVP forms require consent and show a per-invitation privacy notice; public `/privacy` page.
- IPs are stored only as salted hashes; device tokens likewise.

## 14. Testing strategy

| Layer            | Tool                             | Where                                                                                                                                                         | Command                                                                             |
| ---------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Unit / component | Vitest + Testing Library (jsdom) | `src/**/*.test.{ts,tsx}` — also imports and tests the Edge Function handlers and `_shared/*`                                                                  | `npm test` (`vitest run`), `npm run test:watch`                                     |
| Database         | pgTAP                            | `supabase/tests/*.test.sql` (schema, builder, media/RSVP, privacy/sharing, backup/restore)                                                                    | `npm run test:db` (`scripts/test-db.sh`, local DB via host `psql` or `docker exec`) |
| End-to-end       | Playwright                       | `e2e/*.spec.ts`; projects **desktop** (Desktop Chrome, all specs except `*responsive.spec.ts`) and **mobile** (Pixel 7, only `*responsive.spec.ts`); 1 worker | `npm run test:e2e`                                                                  |
| Live smoke       | Playwright                       | `e2e-live/smoke.spec.ts`, read-only, never signs in                                                                                                           | `npx playwright test -c playwright.live.config.ts`                                  |

- E2E runs **only against the local Supabase stack** (`npx supabase start`) and a Vite dev server pointed at it
  (`playwright.config.ts` `webServer` env); it never touches production.
- CI runs only `npm run lint` and `npm test` (on push / manual runs). pgTAP and Playwright are **not** run in CI.
- Other scripts: `npm run typecheck`, `npm run build`, `npm run lint`, `npm run format`, `npm run db:reset`,
  `npm run gen:types`, `npm run seed:generate`, `npm run dev:admin`.

## 15. Known limitations (honest list)

- `editor` / `viewer` roles have no permissions yet.
- Email notifications work only once Resend secrets are set; SMS, Messenger/Viber, Gmail, Google Sheets/Calendar
  integrations do not exist (see [07-integrations.md](07-integrations.md)).
- Link previews refresh on push / every ~30 min; instant refresh needs `GITHUB_DISPATCH_TOKEN`.
- Media files of private invitations are public-by-URL (public bucket).
- Retention purge is manual; no scheduled jobs.
- CSP is a meta tag (no `frame-ancestors`, no reporting); no HTTP security headers are possible on GitHub Pages.
