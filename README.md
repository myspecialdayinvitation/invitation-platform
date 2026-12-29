# My Special Day — Invitation & Event Management Platform

Digital invitations with an admin studio, hosted for free on **GitHub Pages** with a **Supabase** (Postgres + Auth + Storage) backend.

- Live site: https://myspecialdayinvitation.github.io/invitation-platform/
- Admin: https://myspecialdayinvitation.github.io/invitation-platform/admin

## Status

| Milestone                | Scope                                                                                                                                                                                                                                                                                                                                                                 | State                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| M1 Foundation            | Vite + React + TS (strict), Tailwind, Supabase schema/RLS/functions, seed (categories, 14 templates, font pairs), CI/deploy                                                                                                                                                                                                                                           | ✅                                                         |
| M2 Auth & admin shell    | Login, password reset / invite set-password, admin-only routes, responsive shell, dashboard (real stats + activity), event-category CRUD, activity log                                                                                                                                                                                                                | ✅                                                         |
| M3 Invitations           | Lists (all/drafts/published/archived/trash) with search, filters, sort, pagination; duplicate, archive/restore, soft & permanent delete; upcoming events; 6-step wizard with autosave                                                                                                                                                                                 | ✅                                                         |
| M4 Builder               | 43 section types (zod-validated jsonb), drag-and-drop/keyboard reordering, theme editor (presets first, advanced typography collapsed), 14 distinct templates, live device preview, shared public renderer at `/invite/<slug>`                                                                                                                                        | ✅                                                         |
| M5 Media                 | Media library (grid/list, search, filters, multi-select, details drawer with where-used), drag-and-drop multi-upload with progress, magic-byte validation, in-browser WebP optimisation (EXIF orientation applied, EXIF/GPS stripped), video posters, YouTube/Vimeo embeds, replace & protected delete, non-destructive crop/focal point, media picker in the builder | ✅                                                         |
| M6 Guests & RSVP         | Live RSVP form (public + `?g=CODE` private links) via the `submit-rsvp` Edge Function, limits/deadline/dedupe/rate limits, guest lists with codes, CSV import/export (Excel), manual RSVPs, responses, reports, check-in, notifications (bell + page), wizard Test RSVP, RA 10173 consent                                                                             | ✅ (email notifications need a Resend key — see Settings)  |
| M7 Public site & sharing | Link previews (pre-rendered `/invite/<slug>/` Open Graph pages, scheduled + optional instant refresh), QR codes (PNG 1024 px / SVG), share panel (copy, native share, Messenger, Facebook, WhatsApp, Viber, SMS, email) incl. per-guest messages, private invitations served only with a valid guest code, moderated wishes wall                                      | ✅ (instant preview refresh needs `GITHUB_DISPATCH_TOKEN`) |
| M8 Hardening & docs      | CSP, privacy notice (`/privacy`), retention purge, per-guest export/erase, sign-out everywhere, Backup & recovery (JSON/ZIP export, previewed transactional restore), full QA, documentation in [`docs/`](docs/)                                                                                                                                                      | ✅                                                         |

## Architecture

```
GitHub Pages (static SPA, base /invitation-platform/)  ──supabase-js (public anon key)──▶  Supabase
                                                                                         ├─ Auth (admin only, sign-up disabled)
                                                                                         ├─ Postgres + Row Level Security
                                                                                         ├─ Storage bucket "media" (public read, admin write)
                                                                                         ├─ Edge Function "submit-rsvp" (RSVP, private invitations, wishes)
                                                                                         └─ Edge Function "trigger-publish" (admin; optional instant link-preview rebuild)
```

Full documentation lives in [`docs/`](docs/): admin user guide, technical and database documentation, deployment, backup & recovery, security & privacy, integrations and the feature verification report.

- **Security model:** only the _public_ anon key ships to the browser. Every table has RLS: the admin (an active `super_admin`/`admin` profile) has full access; anonymous visitors can only read _published_ invitation content. Guests, RSVPs, notifications, audit logs and profiles are never readable by `anon`. The service-role key is **never** stored in this repo or in the front end.
- **Admin account:** public sign-up is disabled. The owner email `myspecialday.invitation@gmail.com` is automatically given the `super_admin` role when its auth user is created (`handle_new_user()` trigger); every other account gets `viewer` (no admin access).
- **RSVPs:** guests never write to the database directly. The public form calls the `submit-rsvp` Edge Function (`verify_jwt = false`), which validates the request (zod), checks a honeypot and a minimum fill time, rate-limits per salted IP hash (in-memory burst + Postgres sliding window), then calls `rsvp_submit_core()` — a `SECURITY DEFINER` function executable **only by `service_role`** that enforces published/enabled/deadline, guest codes, seat limits, required answers, consent and duplicate handling (same code / email / phone / device ⇒ update). The service-role key exists only inside the function's runtime environment.
- **Media:** photos are optimised in the browser (≤2400 px WebP + 800 px thumbnail; re-encoding removes EXIF/GPS). Section content stores the public URL plus `<field>Meta` (`mediaId`, crop, focal point); a trigger mirrors that into `media_usages`, so “where used” and delete protection are exact and duplicating an invitation copies links, never files.
- **Private invitations:** anonymous REST can read only published **public** invitations. A private invitation's content is returned by the `submit-rsvp` function (action `invitation`, rate limited) only for a valid guest code.
- **Link previews:** after `vite build`, `scripts/prerender-invitations.ts` writes `dist/invite/<slug>/index.html` (SPA shell + Open Graph/Twitter tags) for every published public invitation. The deploy workflow runs on push, every 30 minutes, and on `repository_dispatch` sent by `trigger-publish` when `GITHUB_DISPATCH_TOKEN` is configured.
- **SPA routing on Pages:** `public/404.html` + `public/spa-404.js` / `public/spa-restore.js` (rafgraph/spa-github-pages; external files so the Content-Security-Policy needs no inline script) turn deep links like `/invitation-platform/admin/categories` into working routes.

## Project layout

```
src/
  auth/            AuthProvider (session + profile/role), RequireAdmin guard
  layouts/         AdminLayout (sidebar + mobile drawer), AuthLayout, nav.ts
  pages/auth/      Login, ForgotPassword, ResetPassword (also used by invite links)
  pages/admin/     Dashboard, Categories, ActivityLog, invitations/ (lists + wizard/), templates/, design/,
                   media/, guests/ (hub, guest list, check-in), Notifications, Settings
  pages/public/    PublicInvitationPage (/invite/:slug), TemplateSamplePage (/preview/template/:slug)
  features/        renderer/ (shared public renderer), sections/ (section library + field DSL),
                   theme/ (theme model), invitations/ (draft model, autosave), media/ (validation,
                   optimisation, picker, crop), guests/ (codes, CSV), rsvp/ (form model), notifications/
  lib/             supabase client, env validation, errors, zod schemas, catalog data, api/*
supabase/
  migrations/      schema, RLS, functions (dashboard_stats, duplicate_invitation, audit), storage
  seed.sql         generated from src/lib/catalog (npm run seed:generate)
  functions/       submit-rsvp (Deno Edge Function) + _shared/ (pure logic, also unit-tested by Vitest)
  tests/           pgTAP security & integrity tests
e2e/               Playwright tests (run against LOCAL Supabase only)
.github/workflows/ deploy.yml (Pages), keepalive.yml (prevents free-tier pause)
```

## Local development

Requirements: Node ≥ 22.18, Docker.

```bash
npm ci
npx supabase start                 # local Postgres/Auth/Storage + Mailpit (emails) at http://127.0.0.1:54324
npx supabase status -o env         # copy API_URL and ANON_KEY into .env.local (see .env.example)
npm run dev:admin                  # LOCAL-ONLY admin: admin@local.test / LocalDevOnly-2026
npm run dev                        # http://127.0.0.1:5173/invitation-platform/
# RSVP Edge Function (needed for the public RSVP form and e2e tests):
echo "RSVP_IP_SALT=$(openssl rand -hex 32)" > supabase/functions/.env   # gitignored
echo "RSVP_BURST_LIMIT=200" >> supabase/functions/.env                 # local only: e2e sends many requests from one IP
npx supabase functions serve --env-file supabase/functions/.env
```

| Command                              | What it does                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit` (strict)                                                |
| `npm test`                           | Vitest unit + component tests                                                   |
| `npm run test:db`                    | pgTAP database tests (RLS, constraints, functions) against local Supabase       |
| `npm run test:e2e`                   | Playwright (desktop + mobile) against local Supabase; starts Vite automatically |
| `npm run db:reset`                   | Re-apply migrations + seed locally                                              |
| `npm run gen:types`                  | Regenerate `src/lib/database.types.ts`                                          |

## Deployment

`.github/workflows/deploy.yml` builds and deploys to GitHub Pages on every push to `main`, on `repository_dispatch` (type `publish`, used later by the publish Edge Function) and manually. It needs two **repository variables** (Settings → Secrets and variables → Actions → _Variables_):

| Variable                 | Value                                                   |
| ------------------------ | ------------------------------------------------------- |
| `VITE_SUPABASE_URL`      | `https://<project-ref>.supabase.co`                     |
| `VITE_SUPABASE_ANON_KEY` | the project's anon / publishable key (public by design) |

Pages must use **Source: GitHub Actions** (Settings → Pages).

`.github/workflows/keepalive.yml` pings the Supabase REST API twice a week so the free project is not paused for inactivity.

### Applying database changes to production

New migrations can be applied to the remote project with `SUPABASE_ACCESS_TOKEN=… scripts/apply-remote-migration.sh supabase/migrations/<file>.sql` (Management API; records the version in `supabase_migrations.schema_migrations`). Migrations in `supabase/migrations/` are applied in filename order (e.g. `npx supabase db push` after `npx supabase link`, or via the Supabase SQL editor), followed by `supabase/seed.sql` once. Never create the local dev admin on production.

### Edge Functions (production)

```bash
npx supabase secrets set --project-ref <ref> RSVP_IP_SALT="$(openssl rand -hex 32)"   # once; never commit it
npx supabase functions deploy submit-rsvp --project-ref <ref> --no-verify-jwt
npx supabase functions deploy trigger-publish --project-ref <ref> --no-verify-jwt     # verifies the admin itself
# without the CLI: SUPABASE_ACCESS_TOKEN=… scripts/deploy-function.sh submit-rsvp   (Management API)
```

Optional `GITHUB_DISPATCH_TOKEN` (fine-grained token, this repository only, “Contents: read and write”) lets `trigger-publish` rebuild link previews right after publishing; without it previews refresh on the 30-minute schedule. See [docs/07-integrations.md](docs/07-integrations.md).

Optional email notifications (admin on every RSVP, guest confirmation when enabled per invitation) run **only** when both secrets exist: `RESEND_API_KEY` and `RSVP_EMAIL_FROM` (a sender on a domain verified in Resend). Without them nothing is sent and **Settings → Email notifications** says “not configured”. `RSVP_ALLOWED_ORIGINS` (comma-separated) adds CORS origins beyond the GitHub Pages site.

### Production auth settings

- Sign-ups disabled; Site URL `https://myspecialdayinvitation.github.io/invitation-platform/`
- Redirect allow-list: `https://myspecialdayinvitation.github.io/invitation-platform/**`
- Password reset and invite emails land on `/admin/reset-password`, where the user chooses a password.

## Secrets policy

This repository is **public**. Never commit `.env*` files (except `.env.example`), service-role keys, database passwords or email/API keys. The only Supabase value in the build is the public anon key, supplied via repository variables.
