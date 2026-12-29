# Integrations

What is connected today, how to switch it on, and what future integrations would require.
Rule for this project: **every credential lives in Supabase Edge Function secrets** (Dashboard → Edge Functions →
Secrets, `supabase secrets set`, or the Management API). Never in the repository, never in `VITE_*` variables
(those end up in the public JavaScript bundle), never in GitHub repository variables.

| Integration                                                              | State                           | Needs                                                           |
| ------------------------------------------------------------------------ | ------------------------------- | --------------------------------------------------------------- |
| Email via Resend                                                         | **Built, off until configured** | `RESEND_API_KEY`, `RSVP_EMAIL_FROM`                             |
| Instant link-preview refresh (GitHub `repository_dispatch`)              | **Built, off until configured** | `GITHUB_DISPATCH_TOKEN` (+ optional `GITHUB_REPOSITORY`)        |
| Add to calendar for guests                                               | **Built, no credentials**       | – (Google Calendar link + `.ics` file generated in the browser) |
| Gmail API, Google Sheets, Google Calendar API, SMS, Messenger/Viber bots | **Not built**                   | see section 3                                                   |

> **Deployment note.** The `trigger-publish` function and parts of the sharing work are in the working tree but not
> yet committed at the time of writing. A secret only has an effect once the function that reads it is deployed
> (`supabase functions deploy <name> --no-verify-jwt` or `scripts/deploy-function.sh <name>`).

---

## 1. Email notifications via Resend

### What is sent, and when

Code: [`supabase/functions/_shared/email.ts`](../supabase/functions/_shared/email.ts) and the `submit` branch of
[`supabase/functions/submit-rsvp/handler.ts`](../supabase/functions/submit-rsvp/handler.ts).

Emails are sent **only** when all of the following are true:

1. Both secrets `RESEND_API_KEY` **and** `RSVP_EMAIL_FROM` are set (`emailConfigured()`); otherwise every send is
   skipped as `not_configured`.
2. A guest submitted an RSVP through the public form (`action: 'submit'`) and `rsvp_submit_core` accepted it
   (new **or** updated answer).

Not sent for: honeypot/too-fast submissions, rejected submissions, wizard **Test RSVPs** (they use the
`submit_test_rsvp` RPC, not the function), **manual RSVPs** entered by an admin, wishes, publishing, or anything else.

| Email              | Recipients                                                                                                                                   | Subject                                                      | Body (plain text)                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin notification | Email of every profile with role `super_admin`/`admin` and status `active` (from `rsvp_submit_core`)                                         | `New RSVP: <name> - <invitation title>` or `Updated RSVP: …` | "`<name>` sent an RSVP / updated their RSVP for "`<title>`".", `Response: Attending / Not attending / Maybe`, `Guests: <n>`, "Open the admin panel to see the full response." |
| Guest confirmation | The email the guest typed — only if the invitation's RSVP setting **"Email guests a confirmation (when they give an email)"** (step 5) is on | `Your RSVP for <invitation title>`                           | Greeting, thanks, `Your response: …` (with guest count unless declined), "You can change your answer any time by opening your invitation link again."                         |

Technical details:

- `POST https://api.resend.com/emails` with `Authorization: Bearer <RESEND_API_KEY>`, JSON `{from, to, subject, text}`.
  Plain text only (no HTML, no attachments, no tracking).
- Recipients are de-duplicated, invalid addresses dropped, max 20 per message; subject capped at 200 chars;
  8 s timeout.
- Runs in the background (`EdgeRuntime.waitUntil`): an email failure never delays or fails the RSVP. There is **no
  retry and no queue**; the outcome (`sent` / `skipped` / `failed` + HTTP status) is only written to the function log.
- No other personal data (phone, companions, answers, messages) is put into the emails.

### Exact setup steps

1. Create an account at <https://resend.com>.
2. **Domains → Add Domain.** Use a domain you control (Resend recommends a subdomain such as
   `notify.yourdomain.com`). Add the DNS records Resend shows (SPF and DKIM; DMARC recommended) at your DNS provider
   and wait until the domain shows **Verified**. Without a verified domain Resend only lets you send test emails to
   your own address from `onboarding@resend.dev`, which is useless here.
   (The Settings page text mentions "or sender address"; in practice Resend requires a verified **domain**.)
3. **API Keys → Create API key**, permission _Sending access_, optionally restricted to that domain. Copy it once.
4. Add the two secrets to the Supabase project:
   - Dashboard: **Edge Functions → Secrets** → add `RESEND_API_KEY` and `RSVP_EMAIL_FROM`, or
   - CLI:
     ```bash
     npx supabase secrets set --project-ref <ref> \
       RESEND_API_KEY='re_xxx' \
       RSVP_EMAIL_FROM='My Special Day <rsvp@notify.yourdomain.com>'
     ```
   `RSVP_EMAIL_FROM` must use the verified domain. Secrets are read on each cold start; no redeploy is needed, but
   new values apply to new function instances.
5. Make sure `RSVP_IP_SALT` is also set (required for the whole function, see technical documentation §8).

### How to verify

- **Admin → Settings → Email notifications**: the badge shows **Configured** (green) when both secrets exist, otherwise
  **Not configured** with "API key: set/missing · Sender: set/missing". The status comes from
  `submit-rsvp` `action: 'config'` (admin JWT required). If the function is unreachable it says
  "Could not reach the RSVP service to check its configuration."
- "Configured" only means both secrets exist — it does **not** prove that the key is valid or the domain verified.
  Send a real RSVP on a published invitation and check the Resend dashboard (Emails/Logs) and the Supabase function
  logs (`{"fn":"submit-rsvp","msg":"email","result":{…}}`).

---

## 2. `GITHUB_DISPATCH_TOKEN` — instant link-preview refresh

Without this token, link previews (Open Graph pages under `/invite/<slug>/`) are rebuilt on every push to `main` and
by the scheduled workflow every ~30 minutes. With it, `trigger-publish` asks GitHub to rebuild right after
publish/unpublish/important edits (debounced to one dispatch per 120 s). See technical documentation §9–10.

### Create the token (fine-grained personal access token)

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Resource owner:** `myspecialdayinvitation` (the organisation/account that owns the repository; an organisation
   may require owner approval for fine-grained tokens).
3. **Expiration:** set one (e.g. 90 days or 1 year) and put a **calendar reminder** a week before it expires. When it
   expires, dispatches fail (logged as `failed`, "GitHub responded 401") and previews fall back to the 30-minute
   schedule.
4. **Repository access:** _Only select repositories_ → **`myspecialdayinvitation/invitation-platform`** only.
5. **Repository permissions:** **Contents: Read and write** (required by `POST /repos/{owner}/{repo}/dispatches`).
   _Metadata: Read-only_ is added automatically. Nothing else.
6. Generate and copy the token.

### Store it (Edge Function secret only)

- Dashboard: **Edge Functions → Secrets** → `GITHUB_DISPATCH_TOKEN`, or
- CLI: `npx supabase secrets set --project-ref <ref> GITHUB_DISPATCH_TOKEN='github_pat_xxx'`, or
- Management API: `POST https://api.supabase.com/v1/projects/<ref>/secrets` with body
  `[{"name":"GITHUB_DISPATCH_TOKEN","value":"github_pat_xxx"}]` and a Supabase personal access token.

Optional secret **`GITHUB_REPOSITORY`** (`owner/repo`): overrides the target repository. If unset (or empty) the code
uses `DEFAULT_REPO = 'myspecialdayinvitation/invitation-platform'`. Only set it for a fork or rename.

The workflow side is already in place: `.github/workflows/deploy.yml` listens to `repository_dispatch` with
`types: [publish]`. No GitHub-side secret is needed for this.

### How to verify

1. Open an invitation in the wizard → **step 6 "Preview & publish"** → card **"Link preview status"**.
   The row **Instant refresh** shows **On** when the secret is set (other values: _Not set up_, _Status unavailable_
   if the function cannot be reached). When On, a **"Refresh link preview now"** button appears (published invitations).
2. Click it: the toast says "Link preview is being refreshed now (usually 1–3 minutes)." A new run with event
   `repository_dispatch` appears in GitHub → Actions → "Deploy to GitHub Pages", and "Last site build" updates.
3. A second click within 2 minutes reports that a refresh was started moments ago (debounced).
4. Audit trail: table `public.site_rebuild_requests` (`outcome` = `dispatched` / `debounced` / `not_configured` /
   `failed`, `detail` e.g. "GitHub responded 403").

Typical failures: `403`/`404` → wrong repository selected or missing _Contents: Read and write_; `401` → token
expired or revoked.

---

## 3. Future integrations — NOT built, nothing simulated

None of the following exists in the code. There are no stubs, fake toggles or "coming soon" switches that pretend to
work. If built, each would run **server-side in a Supabase Edge Function**, with credentials stored as Edge Function
secrets (or, for per-user OAuth refresh tokens, in a table readable only by `service_role`), never in the repository
or the front end.

### 3.1 Gmail API (send email from a Google account instead of Resend)

- Google Cloud project with the **Gmail API** enabled.
- **OAuth consent screen** (Google Auth Platform): app name, support email, authorised domain
  (`myspecialdayinvitation.github.io` cannot be verified as an owned domain — a custom domain would be needed for a
  public app), privacy policy URL, user type _External_ (or _Internal_ for a Workspace organisation).
- **OAuth client ID** (type _Web application_) with an authorised redirect URI pointing to an Edge Function callback.
- Scope **`https://www.googleapis.com/auth/gmail.send`** — classified by Google as **sensitive**: a public app needs
  OAuth app verification (demo video, justification) before non-test users can authorise it; in "Testing" mode refresh
  tokens expire after 7 days and only listed test users can sign in. Avoid `https://mail.google.com/`,
  `gmail.compose`, `gmail.modify` — those are **restricted** and additionally require an annual third-party security
  assessment (CASA).
- Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and the account's refresh token (secret or service-role-only
  table). Sending limits of the Google account apply.
- Alternative for a Google Workspace domain: service account with domain-wide delegation for `gmail.send` (set up by a
  Workspace admin) — still a server-side secret (the service-account JSON key).

### 3.2 Google Sheets (e.g. live export of guests/RSVPs)

Today the app offers **CSV/Excel export** of guests and responses in the browser; there is no Sheets sync.

- Google Cloud project with the **Google Sheets API** enabled.
- Option A — **service account** (simplest for one owner): create a service account + JSON key; share the target
  spreadsheet with the service-account email as Editor. Scope `https://www.googleapis.com/auth/spreadsheets`.
  Secret: the JSON key (e.g. `GOOGLE_SERVICE_ACCOUNT_JSON`). No consent screen needed.
- Option B — **OAuth** on behalf of the owner: consent screen + OAuth client as in 3.1. Prefer the non-sensitive
  `https://www.googleapis.com/auth/drive.file` (only files the app created or the user picked); the full
  `spreadsheets` scope is **sensitive** and needs verification for a public app.
- Note: exporting guest personal data to Google is a new processor under RA 10173 — update the privacy notice.

### 3.3 Google Calendar API

Guests **already** get add-to-calendar options without any API: a "Google Calendar" link (`googleCalendarUrl`) and an
"Apple / Outlook (.ics)" download (`buildIcs`), rendered by `CalendarButtons` in
`src/features/renderer/sections/Event.tsx` (Event details and Add-to-calendar sections). No credentials are involved.

A Calendar API integration (e.g. putting events into the host's calendar or sending calendar invites) would need:
Google Cloud project with the **Google Calendar API**, consent screen + OAuth client, scope
`https://www.googleapis.com/auth/calendar.events` (or the narrower `calendar.events.owned` / `calendar.app.created`),
which are sensitive → verification for a public app; secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, refresh token.

### 3.4 SMS (Semaphore for the Philippines, or Twilio)

The share panel today only opens the phone's own SMS app with a prefilled message (`sms:` link); nothing is sent by the
server.

- **Semaphore** (semaphore.co): account (company name and reason are asked at sign-up), prepaid credits, **API key**.
  **Sender Name** (max 11 alphanumeric characters, business use, approval takes up to 5 business days; the first
  sender name is free, additional ones are billed monthly). Cost per its FAQ at the time of writing: 1 credit per
  160-character SMS (longer messages billed per 153-character segment), 1 credit = ₱0.56 incl. VAT — check current
  pricing. Endpoint `https://api.semaphore.co/api/v4/messages`. Secrets: `SEMAPHORE_API_KEY`, `SEMAPHORE_SENDER_NAME`.
- **Twilio**: Account SID, Auth Token (or API key/secret), a sending number or registered alphanumeric sender ID
  (country rules apply); per-segment pricing by destination country. Secrets: `TWILIO_ACCOUNT_SID`,
  `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`.
- Either way: rate limiting, opt-out handling and consent for guest phone numbers would have to be added.

### 3.5 Messenger and Viber bots

The share panel today only opens Messenger/Viber share links on the user's device; there are no bots.

- **Facebook Messenger**: Facebook Page, Meta app (Meta for Developers) with the Messenger product, **Page access
  token** with the **`pages_messaging`** permission (App Review required before it works for the public), a webhook
  (Edge Function) with a verify token and app-secret signature check. Policy: a business can only reply within the
  **standard messaging window** (24 h after the user's last action); it cannot message guests first.
  Secrets: `META_PAGE_ACCESS_TOKEN`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`.
- **Viber**: since 5 Feb 2024 new Viber chatbots are created only on **commercial terms** (application via Rakuten
  Viber / its official partners, monthly maintenance fee per bot plus charges for chatbot-initiated messages).
  Bot **authentication token** (`X-Viber-Auth-Token`), webhook endpoint. Secret: `VIBER_BOT_TOKEN`.

---

## 4. Secrets reference (current code)

| Secret                                                           | Read by                          | Required                 | Effect when missing                                                                               |
| ---------------------------------------------------------------- | -------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------- |
| `RSVP_IP_SALT`                                                   | `submit-rsvp`                    | **yes**                  | All public actions return 503 `NOT_CONFIGURED` (RSVP, wishes and private invitations unavailable) |
| `RESEND_API_KEY` + `RSVP_EMAIL_FROM`                             | `submit-rsvp`                    | no                       | No emails; Settings shows "Not configured"                                                        |
| `RSVP_ALLOWED_ORIGINS`                                           | `submit-rsvp`, `trigger-publish` | no                       | Only the built-in origins (GitHub Pages site + local dev ports) are allowed                       |
| `RSVP_BURST_LIMIT`                                               | `submit-rsvp`                    | no (local e2e only)      | Default 6 requests / 10 s per IP                                                                  |
| `GITHUB_DISPATCH_TOKEN`                                          | `trigger-publish`                | no                       | No instant refresh; "Instant refresh: Not set up"                                                 |
| `GITHUB_REPOSITORY`                                              | `trigger-publish`                | no                       | Defaults to `myspecialdayinvitation/invitation-platform`                                          |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | both                             | provided by the platform | –                                                                                                 |

Locally, function secrets go in `supabase/functions/.env` (gitignored).
