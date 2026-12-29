# 08 · Feature verification report

Status of **every requirement in the product specification (sections 2–18)**, as of the final M7/M8 delivery.

| Status                             | Meaning                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| ✅ **Completed + tested**          | Implemented and covered by an automated test that ran green in the final run (named below). |
| ☑️ **Completed (not auto-tested)** | Implemented and checked by hand / by code review, but no automated test asserts it.         |
| 🟡 **Partial**                     | Some of the requirement works; the gap is stated.                                           |
| ⏳ **Pending**                     | Not built. Nothing in the app pretends otherwise.                                           |

## Evidence: final test runs

| Suite                                                             | Command                                            | Result                                                                             |
| ----------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Unit + component (Vitest)                                         | `npm test`                                         | **184 / 184 passed (14 files)**                                                    |
| Database (pgTAP: RLS, constraints, functions)                     | `npm run test:db`                                  | **232 / 232 assertions passed (5 files)**                                          |
| End-to-end (Playwright, local Supabase, Desktop Chrome + Pixel 7) | `npm run test:e2e`                                 | **56 / 56 passed in one full run (15 spec files: 49 desktop + 7 mobile), 6.2 min** |
| Live smoke (deployed site, read-only)                             | `npx playwright test -c playwright.live.config.ts` | **see “Live verification” below**                                                  |
| Lint / types                                                      | `npm run lint`, `npm run typecheck`                | clean                                                                              |
| Dependency audit                                                  | `npm audit`                                        | 0 vulnerabilities                                                                  |
| Secret scan (full git history)                                    | `gitleaks git`                                     | no leaks (35 commits)                                                              |

Test files referenced below: `e2e/*.spec.ts` (Playwright), `src/**/*.test.ts(x)` (Vitest), `supabase/tests/*.test.sql` (pgTAP).

---

## 17. Mandatory QA scenarios

| #   | Scenario                       | Status | Evidence                                                                                                                                                                                                                                                    |
| --- | ------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Create toddler birthday        | ✅     | `invitations.spec.ts` › create a toddler (1st) birthday from the Little Princess template                                                                                                                                                                   |
| 2   | Create adult birthday          | ✅     | `invitations.spec.ts` › create an adult birthday from a blank design                                                                                                                                                                                        |
| 3   | Create wedding                 | ✅     | `invitations.spec.ts` › create a wedding (couple names) in another time zone                                                                                                                                                                                |
| 4   | Create custom occasion         | ✅     | `invitations.spec.ts` › create a custom occasion, then an invitation for it; `categories.spec.ts`                                                                                                                                                           |
| 5   | Duplicate invitation           | ✅     | `invitations.spec.ts` › duplicate an invitation (guests and RSVPs are never copied); pgTAP `database.test.sql`, `builder.test.sql`                                                                                                                          |
| 6   | Upload photos                  | ✅     | `media.spec.ts` › uploads photos: optimised to WebP, EXIF orientation applied, GPS stripped; rejects fakes                                                                                                                                                  |
| 7   | Upload or embed videos         | ✅     | `media.spec.ts` › uploads a video and embeds a YouTube link                                                                                                                                                                                                 |
| 8   | Rearrange sections             | ✅     | `invitations.spec.ts` › rearrange, hide and add sections (mouse-free) and they persist                                                                                                                                                                      |
| 9   | Save drafts                    | ✅     | `invitations.spec.ts` › autosave, Save draft and the unsaved-changes guard                                                                                                                                                                                  |
| 10  | Publish                        | ✅     | `invitations.spec.ts` › publish, then open /invite/&lt;slug&gt; as an anonymous guest                                                                                                                                                                       |
| 11  | Open public URLs               | ✅     | same + `sharing.spec.ts` › build: link-preview pages…SPA still boots; live smoke `e2e-live/smoke.spec.ts`                                                                                                                                                   |
| 12  | Submit RSVPs                   | ✅     | `rsvp.spec.ts` (public link, private link), `rsvp.responsive.spec.ts` (mobile)                                                                                                                                                                              |
| 13  | Verify dashboard updates       | ✅     | `rsvp.spec.ts` › admin: dashboard and reports update…; `dashboard.spec.ts`                                                                                                                                                                                  |
| 14  | Guest limits                   | ✅     | `rsvp.spec.ts` › private link…enforces their seat limit; public link limit, deadline…                                                                                                                                                                       |
| 15  | QR codes                       | ✅     | `sharing.spec.ts` › step 6: QR preview + PNG (1024 px) / SVG downloads; guest row…per-guest QR; Vitest `sharing.test.ts` (quiet zone)                                                                                                                       |
| 16  | Google Maps directions         | ✅     | `sharing.spec.ts` › countdown start/end messages and directions links for address and coordinates; `renderer.spec.ts`; Vitest `links.test.ts`                                                                                                               |
| 17  | Countdown accuracy             | ✅     | `invitations.spec.ts` › countdown is accurate (event time zone, live seconds); `sharing.spec.ts` (live/ended messages); Vitest `time.test.ts` (DST)                                                                                                         |
| 18  | Mobile & desktop layouts       | ✅     | all `*.responsive.spec.ts` (Pixel 7), `renderer.spec.ts` › every template at 360 px without overflow                                                                                                                                                        |
| 19  | Data isolation                 | ✅     | `invitations.spec.ts` › data isolation: editing invitation A never changes invitation B; pgTAP                                                                                                                                                              |
| 20  | Admin security & guest privacy | ✅     | `auth.spec.ts` (protected routes, non-admin denied), `rsvp.spec.ts` › guest privacy: anonymous REST cannot read guests or responses, `sharing.spec.ts` › private invitation content…; pgTAP `privacy_sharing.test.sql`, `database.test.sql`; `a11y.spec.ts` |
| 21  | Archiving & restoration        | ✅     | `invitations.spec.ts` › archive and restore; trash and permanent delete; `backup.spec.ts`                                                                                                                                                                   |
| 22  | CSV import & export            | ✅     | `rsvp.spec.ts` › …CSV import/export…; Vitest `guests.test.ts` (CSV injection, duplicates)                                                                                                                                                                   |

---

## 2. Event categories

| Requirement                                                                                                      | Status | Evidence / notes                                                                                    |
| ---------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------- |
| All listed categories (Birthdays, Weddings, Family & religious, Academic & corporate, Other incl. Custom) seeded | ✅     | `src/lib/catalog/categories.ts`, `supabase/seed.sql`; `categories.spec.ts`                          |
| Admin creates custom categories without code                                                                     | ✅     | `categories.spec.ts` › create, edit and delete a custom category; built-in categories are protected |

## 3. Admin dashboard

| Requirement                                                                                                                           | Status | Evidence / notes                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview stats (invitations, published, drafts, upcoming, completed, archived, guests, confirmed, declined, pending, recent activity) | ✅     | `dashboard.spec.ts` › shows real statistics from dashboard_stats(); `rsvp.spec.ts`                                                                                                                                                                                      |
| Dashboard: Overview, Upcoming Events, Recent Activities                                                                               | ✅     | `dashboard.spec.ts`                                                                                                                                                                                                                                                     |
| Invitation mgmt: All, Create, Templates, Drafts, Published, Archived                                                                  | ✅     | `invitations.spec.ts`                                                                                                                                                                                                                                                   |
| Guest mgmt: Guest Lists, RSVP Responses, Check-in, RSVP Reports                                                                       | ✅     | `rsvp.spec.ts`, `rsvp.responsive.spec.ts`                                                                                                                                                                                                                               |
| Media: Library, Photos, Videos, Uploads                                                                                               | ✅     | `media.spec.ts` (tabs at `/admin/media/photos                                                                                                                                                                                                                           | videos | uploads`) |
| Customization: Categories, Design themes, Color palettes, Fonts, Reusable sections                                                    | ✅     | `invitations.spec.ts` › templates gallery, save as template and reusable sections; Design library page                                                                                                                                                                  |
| System: Notifications, Activity logs, Backup and Recovery, Privacy settings, Account settings                                         | ✅     | `rsvp.spec.ts` (notifications), `backup.spec.ts`, `sharing.spec.ts` (privacy/retention in Settings)                                                                                                                                                                     |
| System: **User Management**                                                                                                           | 🟡     | Single-admin decision (Revision 1): roles exist in the DB (`super_admin/admin/editor/viewer`), non-admins are blocked (`auth.spec.ts`), invite-link onboarding works, but there is **no user-management screen**; extra admins are invited from the Supabase dashboard. |
| Search, filters, loading, tooltips, confirmations, clear messages                                                                     | ✅     | `invitations.spec.ts`, `categories.spec.ts`, `dashboard.spec.ts` › error state with retry                                                                                                                                                                               |

## 4. Invitation creation wizard

| Requirement                                                                                                               | Status | Evidence / notes                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| Step 1 occasion: category, templates, blank, duplicate, save designs as templates                                         | ✅     | `invitations.spec.ts` (toddler / blank / templates gallery, save as template)                                           |
| Step 2 event info (title, names, host, message, date/time, time zone, venue, address, maps URL, dress code, instructions) | ✅     | `invitations.spec.ts`, `wizard.responsive.spec.ts`                                                                      |
| Step 3 design (palette, typography, background, decorations, layout, animations, buttons, photos/videos/logos)            | ✅     | `invitations.spec.ts`; Vitest `renderer.test.tsx`, `model.test.ts`                                                      |
| Step 4 content: add/remove/edit/hide/show/reorder                                                                         | ✅     | `invitations.spec.ts` › rearrange, hide and add sections                                                                |
| Step 5 RSVP: enable, deadline, limits, plus-one, attendance choices, questions                                            | ✅     | `rsvp.spec.ts`                                                                                                          |
| Step 6 preview (desktop/tablet/mobile), test RSVP, publish, unique URL, **QR code**                                       | ✅     | `rsvp.spec.ts` › wizard Test RSVP; `invitations.spec.ts` › publish; `sharing.spec.ts` › step 6 QR + link-preview status |
| Reliable draft saving + autosave                                                                                          | ✅     | `invitations.spec.ts` › autosave…; Vitest `useAutosave.test.ts`; pgTAP `save_invitation`                                |

## 5. Modular sections

| Requirement                                                                                                                                                                                                           | Status | Evidence / notes                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Essential sections (opening, hero, celebrant/couple, message, date & time, venue, map, countdown, gallery, video gallery, RSVP, program, dress code, contact, closing, footer)                                        | ✅     | `src/features/sections/registry.ts` (43 types); `renderer.spec.ts`; Vitest `renderer.test.tsx`                                                                        |
| Optional sections (stories, timeline, parents/host messages, entourage, sponsors, ceremony, reception, gift registry/preferences, seating/table info, FAQ, transport, accommodation, social, custom text/image/video) | ✅     | registry + every template sample renders (`renderer.test.tsx`, `renderer.spec.ts`)                                                                                    |
| Wishes wall (from the section library)                                                                                                                                                                                | ✅     | **New in M7**: `sharing.spec.ts` › wishes wall…; `sharing.responsive.spec.ts`; Vitest `renderer.test.tsx`, `rsvp.test.ts` (handler); pgTAP `privacy_sharing.test.sql` |
| Seating arrangements / table assignments as a guest-facing lookup                                                                                                                                                     | 🟡     | Table/seat are stored per guest and shown in admin lists, check-in and CSV; there is no public "find my table" section (would expose other guests).                   |
| Recommended sections per category, none forced                                                                                                                                                                        | ☑️     | Category recommendations shown in steps 1 and 4 (`OccasionStep.tsx`, `ContentStep.tsx`); sections are optional and removable. Not separately asserted by a test.      |

## 6. Photo & video management

| Requirement                                                                          | Status | Evidence / notes                                                                                                        |
| ------------------------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| Multi-upload, drag-drop, progress, validation, size limits                           | ✅     | `media.spec.ts`; Vitest `media.test.ts` (magic bytes, limits)                                                           |
| Cover, profile, hero background, gallery, slideshow/carousel/grid, lightbox          | ✅     | `renderer.spec.ts` (lightbox), `media.spec.ts` (picker → hero)                                                          |
| Crop, positioning (focal point), captions, ordering, replacement                     | ✅     | `media.spec.ts`; Vitest `media.test.ts`; pgTAP `media_rsvp.test.sql` (replace)                                          |
| Video uploads, YouTube, Vimeo, thumbnails, playback controls, no autoplay with sound | ✅     | `media.spec.ts`; Vitest `links.test.ts`                                                                                 |
| Welcome video / montage / couple story video / optional background video             | ☑️     | Video & custom-video sections and hero `backgroundVideo` field (muted). Rendered in samples; not individually asserted. |
| Image optimisation, secure storage, per-invitation association                       | ✅     | `media.spec.ts` (WebP, EXIF/GPS stripped); bucket MIME allow-list + 50 MB limit (`20261229000400_storage.sql`)          |
| Prevent deleting media used by active invitations                                    | ✅     | `media.spec.ts` › delete is blocked while an active invitation uses the file                                            |

## 7. RSVP & guest management

| Requirement                                                                                                       | Status | Evidence / notes                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Guest fields (name, email, mobile, code, attendance, count, companions, meal, dietary, requests, message)         | ✅     | `rsvp.spec.ts`; Vitest `rsvp.test.ts`                                                                                            |
| Joyfully Accepts / Regretfully Declines / Maybe; per-event fields                                                 | ✅     | `rsvp.spec.ts`; Vitest `rsvp.test.tsx`                                                                                           |
| RSVP dashboard (invited, confirmed, declined, pending, expected, %, recent)                                       | ✅     | `rsvp.spec.ts` › admin: dashboard and reports update                                                                             |
| Add/edit/delete/search/filter, CSV import, CSV/Excel export, manual RSVP, edit responses, dates, individual links | ✅     | `rsvp.spec.ts`                                                                                                                   |
| Public links, private links, unique codes, plus-one, limits                                                       | ✅     | `rsvp.spec.ts`                                                                                                                   |
| Prevent duplicate submissions                                                                                     | ✅     | `rsvp.spec.ts` › a second submit updates instead of duplicating; pgTAP                                                           |
| Guest info never public                                                                                           | ✅     | `rsvp.spec.ts` › guest privacy…; pgTAP; **private invitation content now gated** (`sharing.spec.ts`, `privacy_sharing.test.sql`) |

## 8. Countdown & program

| Requirement                                                               | Status | Evidence / notes                                                                                                                                                            |
| ------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real-time d/h/m/s in the event time zone                                  | ✅     | `invitations.spec.ts` › countdown is accurate; Vitest `time.test.ts` (DST-safe)                                                                                             |
| Messages when the event starts / ends                                     | ✅     | `sharing.spec.ts` › countdown start/end messages…; Vitest `time.test.ts`                                                                                                    |
| Toggleable                                                                | ✅     | section can be hidden (`invitations.spec.ts` hide/show)                                                                                                                     |
| Schedule builder (time, title, description, image, location), reorderable | ✅     | `ProgramEditor.tsx` (dnd-kit + keyboard); pgTAP `builder.test.sql` (save order); rendered in `renderer.spec.ts` samples. Reorder UI itself: ☑️ not separately e2e-asserted. |

## 9. Design system & templates

| Requirement                                                                                                                                  | Status | Evidence / notes                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------- |
| The 14 named templates                                                                                                                       | ✅     | `renderer.spec.ts` › every template renders at 360 px; Vitest `renderer.test.tsx` |
| Colour picker, presets, fonts, pairing presets (default) + advanced typography, background, spacing, frames, buttons, animation, decorations | ✅     | `invitations.spec.ts`; Vitest `model.test.ts`, `renderer.test.tsx`                |
| Polished, not generic; restrained animation (respects reduced motion)                                                                        | ☑️     | Design review + screenshots; `prefers-reduced-motion` honoured in the renderer.   |

## 10. Public invitation website

| Requirement                                                                                          | Status | Evidence / notes                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unique URL `/invite/<slug>`                                                                          | ✅     | `invitations.spec.ts`, live smoke                                                                                                                                           |
| Guest flow: cover → open → sections → media → details → countdown → directions → RSVP → confirmation | ✅     | `renderer.spec.ts`, `rsvp.spec.ts`, `sharing.spec.ts`                                                                                                                       |
| Mobile-first; tablets and desktop                                                                    | ✅     | `*.responsive.spec.ts`, `renderer.spec.ts` (360 px)                                                                                                                         |
| Works when opened from Facebook, Messenger, Viber, WhatsApp, SMS, email                              | 🟡     | Links, link-preview tags and in-app-browser-safe layout are implemented and tested in Chromium; real in-app browsers of those apps were **not** tested on physical devices. |

## 11. QR & sharing

| Requirement                                                                                                | Status | Evidence / notes                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unique URL, copy link                                                                                      | ✅     | `sharing.spec.ts` (copy link)                                                                                                                                                                                                                  |
| Downloadable QR (PNG 1024 px with quiet zone, SVG) per invitation and per guest                            | ✅     | `sharing.spec.ts`, Vitest `sharing.test.ts`                                                                                                                                                                                                    |
| Social sharing (Messenger, Facebook, WhatsApp, Viber, Telegram, X), SMS (iOS/Android), email, native share | ✅     | URL building: Vitest `sharing.test.ts` (encoding for every target and UA); UI: `sharing.spec.ts`, `sharing.responsive.spec.ts`. Native Web Share sheet itself: ☑️ (browser feature, not automatable).                                          |
| Per-guest personalised message templates                                                                   | ✅     | `sharing.spec.ts` › guest row: personalised message…                                                                                                                                                                                           |
| Social metadata (title, description, image, event info) – attractive link previews                         | ✅     | `sharing.spec.ts` › build: link-preview pages…; Vitest `sharing.test.ts` (OG); live smoke (deployed `/invite/<slug>/`)                                                                                                                         |
| Preview refresh on publish                                                                                 | 🟡     | Automatic on push and **every 30 minutes**; _instant_ refresh requires the owner to add `GITHUB_DISPATCH_TOKEN` (not configured; UI says so — `sharing.spec.ts` asserts "Not set up"). Private invitations deliberately get a generic preview. |

## 12. Notifications & integrations

| Requirement                                                         | Status | Evidence / notes                                                                                                                                                                    |
| ------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| On RSVP: save, update stats, record activity, notify admin (in-app) | ✅     | `rsvp.spec.ts`; pgTAP                                                                                                                                                               |
| New wish notifies the admin (in-app)                                | ✅     | pgTAP `privacy_sharing.test.sql`                                                                                                                                                    |
| Admin email + optional guest confirmation email                     | 🟡     | Implemented (Resend adapter, unit-tested in `rsvp.test.ts`) but **not configured**: no `RESEND_API_KEY` / `RSVP_EMAIL_FROM`. Settings shows "Not configured" (`dashboard.spec.ts`). |
| Future Gmail, Google Sheets, Google Calendar, SMS, messaging        | ⏳     | Not built, not simulated. Requirements documented in `docs/07-integrations.md`. Guests can already add the event to Google/Apple calendars (links/.ics).                            |

## 13. Database

| Requirement                                                                                                                                                      | Status | Evidence / notes                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entities (admins/users=profiles, categories, templates, invitations, sections, event details, guests, RSVPs, media, programs, themes, notifications, audit logs) | ✅     | `docs/03-database-documentation.md`; pgTAP (232 assertions)                                                                                                                                              |
| Independent data per invitation; duplicates never copy RSVPs/guests; templates separate                                                                          | ✅     | pgTAP `database.test.sql`, `builder.test.sql`; `invitations.spec.ts`                                                                                                                                     |
| Archived recoverable, safe deletion, restoration                                                                                                                 | ✅     | `invitations.spec.ts`; `backup.spec.ts`                                                                                                                                                                  |
| Backup & recovery                                                                                                                                                | ✅     | `backup.spec.ts` (download → wipe → restore → restore as copy); pgTAP `backup_restore.test.sql`; Vitest `backup.test.ts`                                                                                 |
| Automatic off-site backups                                                                                                                                       | 🟡     | Supabase Free has no automatic backups; the platform provides manual JSON/ZIP export. A scheduled dump via GitHub Actions is intentionally not used (public repo). See `docs/05-backup-and-recovery.md`. |

## 14. Security & privacy

| Requirement                                                        | Status  | Evidence / notes                                                                                                                                                                                                                         |
| ------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secure admin auth, protected routes, RBAC                          | ✅      | `auth.spec.ts`; Vitest `RequireAdmin.test.tsx`; pgTAP                                                                                                                                                                                    |
| Server-side validation                                             | ✅      | Edge Function zod + `rsvp_submit_core` / `wish_submit_core`; Vitest `rsvp.test.ts`; pgTAP                                                                                                                                                |
| Secure sessions (refresh rotation, sign out everywhere)            | ✅ / ☑️ | Session persistence + sign-out: `auth.spec.ts`. "Sign out on all devices" button: present (`sharing.spec.ts`), global revocation itself ☑️ (Supabase `signOut({scope:'global'})`).                                                       |
| Rate limiting & spam protection (RSVP, wishes, private page loads) | ✅      | Vitest `rsvp.test.ts` (429, honeypot, fill time); `rsvp.spec.ts`                                                                                                                                                                         |
| Secure uploads                                                     | ✅      | `media.spec.ts`, bucket MIME/size limits                                                                                                                                                                                                 |
| SQL injection / XSS protection                                     | ✅      | Parameterised PostgREST/RPC only; no `dangerouslySetInnerHTML` (grep); OG HTML escaping (Vitest `sharing.test.ts`); CSV formula neutralisation (`guests.test.ts`); CSP without inline scripts (`sharing.spec.ts` build test, live smoke) |
| Private guest records; private invitations                         | ✅      | `rsvp.spec.ts`, `sharing.spec.ts`, pgTAP `privacy_sharing.test.sql`                                                                                                                                                                      |
| Audit logs                                                         | ✅      | pgTAP `database.test.sql`; Activity log page                                                                                                                                                                                             |
| Philippine Data Privacy Act                                        | ✅      | Consent on RSVP form (`rsvp.spec.ts`), `/privacy` notice, retention purge, per-guest export/erase (`sharing.spec.ts`; pgTAP). Legal review by a DPO/lawyer: not done.                                                                    |
| No credentials/keys/guest info in frontend or repo                 | ✅      | gitleaks (no leaks), only anon key in build                                                                                                                                                                                              |
| Clickjacking protection (`frame-ancestors`)                        | 🟡      | Not possible via `<meta>` on GitHub Pages (needs an HTTP header / custom domain behind a proxy).                                                                                                                                         |

## 15. UX & accessibility

| Requirement                                                                                                   | Status | Evidence / notes                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clear nav, empty/loading states, notifications, validation, autosave, unsaved-change warnings, search/filters | ✅     | `dashboard.spec.ts`, `invitations.spec.ts`, `categories.spec.ts`                                                                                             |
| Responsive                                                                                                    | ✅     | `*.responsive.spec.ts`                                                                                                                                       |
| Accessible labels, keyboard navigation, contrast                                                              | ✅     | `a11y.spec.ts` (axe-core WCAG 2.1 AA, no serious/critical violations on public + key admin pages); keyboard-only section reordering in `invitations.spec.ts` |
| Advanced settings separated                                                                                   | ✅     | Advanced typography collapsed by default                                                                                                                     |

## 16. Phases

All seven phases delivered (M1–M8). Phase 7 deployment: GitHub Pages workflow + Supabase migrations/functions applied; live smoke results above.

## 18. Final deliverables

| #   | Deliverable                    | Status | Where                                                         |
| --- | ------------------------------ | ------ | ------------------------------------------------------------- |
| 1   | Functional app                 | ✅     | https://myspecialdayinvitation.github.io/invitation-platform/ |
| 2   | Admin dashboard                | ✅     | `/admin`                                                      |
| 3   | Reusable builder               | ✅     | wizard + sections + reusable sections                         |
| 4   | Template library               | ✅     | 14 templates, save-as-template                                |
| 5   | Photo & video management       | ✅     | Media library                                                 |
| 6   | RSVP system                    | ✅     | public + private links                                        |
| 7   | Guest management               | ✅     | Guests & RSVPs, check-in, CSV                                 |
| 8   | Countdown & program            | ✅     | sections                                                      |
| 9   | QR generation                  | ✅     | Step 6, invitation list, guest list, QR section               |
| 10  | Responsive public pages        | ✅     | `/invite/<slug>`                                              |
| 11  | Database documentation         | ✅     | `docs/03-database-documentation.md`                           |
| 12  | Admin user guide               | ✅     | `docs/01-admin-user-guide.md`                                 |
| 13  | Technical documentation        | ✅     | `docs/02-technical-documentation.md`                          |
| 14  | Deployment documentation       | ✅     | `docs/04-deployment.md`                                       |
| 15  | Backup & recovery instructions | ✅     | `docs/05-backup-and-recovery.md`                              |
| 16  | Feature verification report    | ✅     | this file                                                     |

## Owner actions still needed (cannot be done by the developer)

1. **Email notifications:** create a Resend account, verify a domain, add `RESEND_API_KEY` and `RSVP_EMAIL_FROM` as Supabase Edge Function secrets (`docs/07-integrations.md`).
2. **Instant link-preview refresh (optional):** create a fine-grained GitHub token (this repository only, _Contents: read and write_) and add it as the Supabase secret `GITHUB_DISPATCH_TOKEN`. Without it previews refresh within ~30 minutes.
3. **Backups:** download a backup from _Backup & recovery_ regularly and store it privately.
4. **Privacy:** review the `/privacy` text with whoever acts as your Data Protection Officer; set the retention days in Settings.

## Live verification (deployed site, 2026-12-29)

- Supabase (project `wqydewbxutnlazshutxq`, `ap-northeast-1`): migrations `20261229001000` and `20261229001100` applied through the Management API; Edge Functions `submit-rsvp` (v2) and `trigger-publish` (v1) deployed, `verify_jwt=false` (each verifies what it needs itself).
- Remote checks with the public anon key: anon REST lists only public invitations; `wishes` is not readable by anon except the granted display columns (`guest_id` → permission denied); `submit-rsvp` action `invitation` works; `trigger-publish` refuses non-admins (403); CORS allows only the Pages origin.
- GitHub Actions deploy of `main`: lint, unit tests, build, **“Pre-render link previews”** and **“Security headers check”** steps green.
- `https://myspecialdayinvitation.github.io/invitation-platform/invite/amara-turns-one/` is a generated static page with `og:title` “Amara's 1st Birthday · Amara Celeste”, the default preview image (the invitation has no cover/hero photo) and a correct canonical/og:url.
- Live smoke `e2e-live/smoke.spec.ts` (read-only, desktop + mobile): **8 / 8 passed** — admin redirect to login + CSP meta, OG page boots the SPA without CSP violations, friendly not-found page, public privacy notice, default images and SPA redirect scripts deployed. No data was created on the live project.
- Not verified live: instant link-preview refresh (no `GITHUB_DISPATCH_TOKEN`), email (no Resend key), real Messenger/Viber/WhatsApp crawler rendering of the preview (only the HTML tags were checked).
