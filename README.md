# My Special Day — Invitation & Event Management Platform

Digital invitations with an admin studio, hosted for free on **GitHub Pages** with a **Supabase** (Postgres + Auth + Storage) backend.

- Live site: https://myspecialdayinvitation.github.io/invitation-platform/
- Admin: https://myspecialdayinvitation.github.io/invitation-platform/admin

## Status

| Milestone             | Scope                                                                                                                                                                                                                          | State                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| M1 Foundation         | Vite + React + TS (strict), Tailwind, Supabase schema/RLS/functions, seed (categories, 14 templates, font pairs), CI/deploy                                                                                                    | ✅                                            |
| M2 Auth & admin shell | Login, password reset / invite set-password, admin-only routes, responsive shell, dashboard (real stats + activity), event-category CRUD, activity log                                                                         | ✅                                            |
| M3 Invitations        | Lists (all/drafts/published/archived/trash) with search, filters, sort, pagination; duplicate, archive/restore, soft & permanent delete; upcoming events; 6-step wizard with autosave                                          | ✅                                            |
| M4 Builder            | 43 section types (zod-validated jsonb), drag-and-drop/keyboard reordering, theme editor (presets first, advanced typography collapsed), 14 distinct templates, live device preview, shared public renderer at `/invite/<slug>` | ✅                                            |
| M5–M8                 | Media library, guests & RSVP (form goes live in M6), link previews/QR (M7), hardening                                                                                                                                          | Planned — pages show “Coming in milestone Mx” |

## Architecture

```
GitHub Pages (static SPA, base /invitation-platform/)  ──supabase-js (public anon key)──▶  Supabase
                                                                                         ├─ Auth (admin only, sign-up disabled)
                                                                                         ├─ Postgres + Row Level Security
                                                                                         └─ Storage bucket "media"
```

- **Security model:** only the _public_ anon key ships to the browser. Every table has RLS: the admin (an active `super_admin`/`admin` profile) has full access; anonymous visitors can only read _published_ invitation content. Guests, RSVPs, notifications, audit logs and profiles are never readable by `anon`. The service-role key is **never** stored in this repo or in the front end.
- **Admin account:** public sign-up is disabled. The owner email `myspecialday.invitation@gmail.com` is automatically given the `super_admin` role when its auth user is created (`handle_new_user()` trigger); every other account gets `viewer` (no admin access).
- **SPA routing on Pages:** `public/404.html` + a small script in `index.html` (rafgraph/spa-github-pages) turn deep links like `/invitation-platform/admin/categories` into working routes.

## Project layout

```
src/
  auth/            AuthProvider (session + profile/role), RequireAdmin guard
  layouts/         AdminLayout (sidebar + mobile drawer), AuthLayout, nav.ts
  pages/auth/      Login, ForgotPassword, ResetPassword (also used by invite links)
  pages/admin/     Dashboard, Categories, ActivityLog, invitations/ (lists + wizard/), templates/, design/
  pages/public/    PublicInvitationPage (/invite/:slug), TemplateSamplePage (/preview/template/:slug)
  features/        renderer/ (shared public renderer), sections/ (section library + field DSL),
                   theme/ (theme model), invitations/ (draft model, autosave)
  lib/             supabase client, env validation, errors, zod schemas, catalog data, api/*
supabase/
  migrations/      schema, RLS, functions (dashboard_stats, duplicate_invitation, audit), storage
  seed.sql         generated from src/lib/catalog (npm run seed:generate)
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

### Production auth settings

- Sign-ups disabled; Site URL `https://myspecialdayinvitation.github.io/invitation-platform/`
- Redirect allow-list: `https://myspecialdayinvitation.github.io/invitation-platform/**`
- Password reset and invite emails land on `/admin/reset-password`, where the user chooses a password.

## Secrets policy

This repository is **public**. Never commit `.env*` files (except `.env.example`), service-role keys, database passwords or email/API keys. The only Supabase value in the build is the public anon key, supplied via repository variables.
