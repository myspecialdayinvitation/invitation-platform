# My Special Day — Admin User Guide

This guide is for the person who runs the invitation studio day to day. You do not need any technical knowledge to follow it.

- **Live site:** https://myspecialdayinvitation.github.io/invitation-platform/
- **Admin studio:** https://myspecialdayinvitation.github.io/invitation-platform/admin

In this guide, addresses such as `/admin/guests` mean "the admin address followed by that part", for example `https://myspecialdayinvitation.github.io/invitation-platform/admin/guests`. Words in **bold** are the exact labels you will see on screen.

---

## Contents

1. [Signing in](#1-signing-in)
2. [Finding your way around](#2-finding-your-way-around)
3. [Home](#3-home)
4. [Creating an invitation — the 6-step wizard](#4-creating-an-invitation--the-6-step-wizard)
5. [Recipes for each kind of invitation](#5-recipes-for-each-kind-of-invitation)
6. [Sections: add, hide, reorder and reuse](#6-sections-add-hide-reorder-and-reuse)
7. [Design: colours, fonts and decoration](#7-design-colours-fonts-and-decoration)
8. [Media library: photos and videos](#8-media-library-photos-and-videos)
9. [Guests and RSVPs](#9-guests-and-rsvps)
10. [Public vs private invitations](#10-public-vs-private-invitations)
11. [Sharing and QR codes](#11-sharing-and-qr-codes)
12. [Link previews (Messenger, Facebook, Viber, WhatsApp)](#12-link-previews-messenger-facebook-viber-whatsapp)
13. [Wishes wall](#13-wishes-wall)
14. [Notifications](#14-notifications)
15. [Archive, trash, restore and permanent delete](#15-archive-trash-restore-and-permanent-delete)
16. [Backup and recovery](#16-backup-and-recovery)
17. [Settings: email, privacy, data retention and sign-in security](#17-settings-email-privacy-data-retention-and-sign-in-security)
18. [Templates, design library, categories and activity log](#18-templates-design-library-categories-and-activity-log)
19. [What is not built or not switched on yet](#19-what-is-not-built-or-not-switched-on-yet)
20. [Troubleshooting and FAQ](#20-troubleshooting-and-faq)

---

## 1. Signing in

Only invited administrators can sign in. There is no public "sign up" button.

### Sign in

1. Open `/admin` (or `/admin/login`).
2. Type your **Email** and **Password**. Click the eye icon to see the password you typed.
3. Click **Sign in**.

If something is wrong (for example a mistyped password), a red message appears above the form.

### Forgot your password

1. On the sign-in page, click **Forgot password?**
2. Type your admin email and click **Send reset link**.
3. You will see **Check your email**. For safety, the page shows this message whether or not the email belongs to an admin account.
4. Open the email and click the link. **The link expires after one hour.**
5. On the page **Set a new password**, type your **New password** and **Confirm password**, then save. You will be signed in straight away ("Password saved. You are signed in.").

If the page says **This link can't be used**, the link is invalid, has expired or was already used. Ask for a new link with **Forgot password?**.

> New administrators receive an invite email. It opens the same page, titled **Create your password**.

### Signing out

Click your initials (the round **Account menu** button at the top right) and choose **Sign out**. On a phone, tap **More** in the bottom bar, then **Sign out**. To sign out of _every_ device at once, see [Sign out on all devices](#sign-out-on-all-devices).

> There is no separate "change password" screen inside the studio. To change your password, sign out and use **Forgot password?**.

---

## 2. Finding your way around

**On a computer** a slim bar runs across the top of every page:

- the **My Special Day** logo (click it to go Home);
- four tabs: **Home**, **My events**, **Guests** and **Designs**;
- the **bell** (unread notifications), your **initials** (the account menu) and the plum
  **+ Create invitation** button.

**On a phone** the same places are in a bar at the bottom of the screen: **Home**, **Events**,
**Create**, **Guests** and **More**. **More** opens a sheet with everything else.

Where each feature lives now:

| Feature                                     | Computer                                               | Phone                                                | Address                   |
| ------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------- | ------------------------- |
| Home (overview, next steps, recent replies) | **Home** tab                                           | **Home**                                             | `/admin`                  |
| All invitations (drafts, live, archived)    | **My events** → **All / Drafts / Live / Archived**     | **Events**                                           | `/admin/invitations`      |
| Upcoming events                             | **My events** → **Upcoming**                           | **More** → Upcoming events                           | `/admin/upcoming`         |
| Trash                                       | **My events** → **Trash**, or account menu → **Trash** | **More** → Trash                                     | `/admin/trash`            |
| Create an invitation                        | **+ Create invitation**                                | **Create**                                           | `/admin/invitations/new`  |
| Guest lists, replies, check-in              | **Guests** tab → pick an event                         | **Guests**                                           | `/admin/guests`           |
| Wishes                                      | **Guests** → **Wishes**                                | **More** → Wishes                                    | `/admin/wishes`           |
| Templates                                   | **Designs** → **Templates**                            | **More** → Templates                                 | `/admin/templates`        |
| Design library (colours, fonts)             | **Designs** → **Design library**                       | **More** → Design library                            | `/admin/design`           |
| Reusable sections                           | **Designs** → **Reusable sections**                    | **More** → Reusable sections                         | `/admin/sections`         |
| Media library (photos, videos)              | **Designs** → **Media library**                        | **More** → Media library                             | `/admin/media`            |
| Notifications                               | the **bell**                                           | the **bell** (top right) or **More** → Notifications | `/admin/notifications`    |
| Account settings (email, sessions)          | account menu → **Account settings**                    | **More** → Account settings                          | `/admin/settings`         |
| Privacy & data (guest privacy, retention)   | account menu → **Privacy & data**                      | **More** → Privacy & data                            | `/admin/settings#privacy` |
| Backup & recovery                           | account menu → **Backup**                              | **More** → Backup                                    | `/admin/backup`           |
| Activity log                                | account menu → **Activity log**                        | **More** → Activity log                              | `/admin/activity`         |
| Event categories                            | account menu → **Event categories**                    | **More** → Event categories                          | `/admin/categories`       |

The **Designs** tab opens an overview page (`/admin/designs`) with a card for each design area; the
same four areas are tabs at the top of each design page. Old addresses still work.

---

## 3. Home

Address: `/admin`

Home greets you by the time of day (**Good morning / Good afternoon / Good evening, …**) and shows,
from your real data:

- Three summary tiles: **upcoming events** (events still ahead that are not archived), **guests
  invited** (across all guest lists) and **replies received**, with the response rate (share of
  listed guests who answered) as a bar. Test RSVPs are never counted.
- **Your events**: your next drafts and live invitations (soonest first). Each card shows a small
  picture of the invitation card and envelope, the date, time and venue, its status (**Live**,
  **Draft**), the replies so far ("18 yes · 3 no · 9 waiting", or **Not yet sent** when there is no
  guest list yet) and the buttons **Edit**, **Guests** and **Share**. **View all events** opens My
  events.
- **Next steps** for the event that needs you first: **Add your guest list**, **Publish your
  invitation** (drafts), **Share your invitation** and the optional **Download the QR code**. A step
  is ticked when it is really done. Sharing and QR downloads are remembered on the device where you
  did them (the database has no "shared" field), so on a new device those two steps ask again.
- **Recent replies**: the latest answers with the guest, event and **Yes / No / Maybe**. **View all
  … replies** opens Guests.

When you have no invitations yet, Home shows **Create your first invitation** with the three steps
it takes.

---

## 4. Creating an invitation — the 6-step wizard

Address: `/admin/invitations/new` (or **+ Create invitation** at the top right; **Create** on a phone).

The wizard has six steps, shown as round buttons at the top:

1. **Occasion**
2. **Event info**
3. **Design**
4. **Content**
5. **RSVP**
6. **Preview & publish**

### Step 1 — Occasion

At the top, choose how to start:

- **Template or blank** — start from a ready-made design, or a plain one.
- **Duplicate an existing invitation** — search for an invitation and click **Duplicate**. You choose a new **Link for the copy**. Event details, design, sections, program and RSVP settings are copied. **Guests and RSVP responses are never copied.**

When starting from a template or blank:

1. Under **1. What are you celebrating?**, click an occasion (for example **1st Birthday** or **Wedding**). Use the search box to find one quickly. If yours is missing, click **Custom occasion** (see [section 5.7](#57-a-custom-occasion-new-event-category)).
2. Under **2. Pick a design**, click a template. Templates that suit the chosen occasion are shown first; click **Show all templates** to see all of them. Each built-in template has a **Preview** link that opens a full sample in a new tab. Or choose **Blank design** ("Neutral style with the recommended sections").
3. Click **Continue**.

A draft is created immediately ("Draft created - autosave is on.") and you move to step 2.

> Tip: you can also start from **Templates** (`/admin/templates`) → **Use template**. The template's occasion is then chosen for you.

Later, when editing an existing invitation, step 1 shows **Occasion** (to change the occasion) and **Switch template**. Picking a template there asks **Apply "…"?** with two choices:

- **Design only** — copies the colours, fonts and decoration; your sections stay.
- **Design + sections** — also replaces your current sections and their text. Event info, program items and RSVP settings are kept.

### Step 2 — Event info

This is where the main facts go. The things every invitation needs come first; the rest is folded
under **More options** (it opens by itself if something inside needs fixing):

- **The basics**
  - **Invitation title** — shown in the browser tab and in link previews.
  - **Partner 1** and **Partner 2** (wedding occasions) or **Celebrant name** (all other occasions).
  - **Invitation link** — the end of the web address, for example `/invite/sofia-1st-birthday`. It fills itself in from the title. A green **Available** message means nobody else uses it. If it says "This link is already used by another invitation", change it.
- **When & where** — **Starts**, **Ends (optional)**, **Time zone** (times are entered and shown to guests in this time zone), **Venue name**, **Address**, **Google Maps link**. Paste the _full_ Google Maps link from your browser to get an exact pin; short links (like `maps.app.goo.gl/…`) cannot be read for coordinates, so the map then uses the address.
- **More options**
  - **Event label** — for example "1st Birthday", "Wedding", "Graduation".
  - **Visibility** — **Public - anyone with the link** or **Private**. See [section 10](#10-public-vs-private-invitations).
  - **Hosted by** and **Invitation message**.
  - **Details for guests** — **Dress code**, **Theme / motif**, **Special instructions**, **Contact person**, **Contact phone**, **Contact email**.
  - **Set the map pin manually** (latitude and longitude).

> Warning: once an invitation is live, changing the **Invitation link** breaks links you already shared. The page warns you about this.

### Step 3 — Design

See [section 7](#7-design-colours-fonts-and-decoration).

### Step 4 — Content

See [section 6](#6-sections-add-hide-reorder-and-reuse). The **Program / schedule** section also contains the program editor: click **Add program item** and fill in **Time**, **Title**, **Description**, **Location (optional)** and **Image (optional)**.

### Step 5 — RSVP

1. Turn on **Collect RSVPs for this invitation**. If there is no RSVP section yet, click **Add RSVP section**.
2. **Replies** card:
   - **RSVP deadline (optional)** — in the event's time zone.
   - **Maximum guests per RSVP** (1–50).
   - **Allow a plus-one (one extra seat on top of the maximum)**.
   - **Only invited guests can reply (personal link with guest code required)**.
     Guests on your guest list always get their own seat limit from the guest list. Private invitations always require a guest code.

   Everything below is under **More options** (it opens by itself when something inside needs fixing):

   - **Answer choices** — **Accept**, **Decline**, **Maybe**.

3. **Information to collect** — **Email address**, **Phone number**, **Meal choice** (then type the meal options), **Dietary restrictions**, **Special requests**, **Message to the hosts**.
4. **Privacy & confirmation**
   - **Privacy notice (shown next to the consent checkbox)** — guests must tick "I agree" before sending. The default text refers to the Philippine Data Privacy Act (RA 10173). You can edit it.
   - **Message after a guest replies (optional)**.
   - **Email guests a confirmation (when they give an email)** — _only works when email is configured_ (see [section 17](#email-notifications)). Until then nothing is sent.
5. **Custom questions** — click **Add question** (up to 20). For each: the question text, **Answer type** (**Text**, **Multiple choice** with at least two choices, or **Yes / No**) and **Required**.

### Step 6 — Preview & publish

- **Preview** — choose **Mobile**, **Tablet** or **Desktop**. **Replay opening** plays the opening animation again. The preview uses exactly the same display as the public page.
- **Publish** card — shows **Draft**, **Live** or **Archived**.
  - If something is missing, a yellow list explains what (for example "Set the event date and start time (Event info)." or "Add at least one visible section (Content).").
  - Click **Publish invitation**. You will see "Published! Your invitation is live." To take it offline again, click **Unpublish**.
  - **Public link** with a copy button, and **Open live page** (or **Open admin preview** before publishing). Before publishing, guests who open the link see a "not available" page.
- **Test RSVP** — see below.
- **Share & QR code** — see [section 11](#11-sharing-and-qr-codes).
- **Link preview status** — see [section 12](#12-link-previews-messenger-facebook-viber-whatsapp).
- **Reuse this design** → **Save as template** — saves the theme and sections (with their text) as a new template. Event details, guests and RSVPs are not included.

Click **Done** to go back to the invitations list.

#### Test RSVP

Use this to try the RSVP form safely before guests do.

1. In step 6, turn on **Test mode in preview**.
2. Optionally type a **Guest code (optional)** from your guest list to test a personal link.
3. Fill in and send the RSVP form inside the preview.
4. The card counts your test answers ("… test RSVP(s)"). Test answers are kept separately, are **never counted** in reports or on Home, and never create notifications.
5. Click **Clear test RSVPs** when done.

If the card says **RSVPs are turned off in step 5** or **Add a visible RSVP section in the Content step first.**, fix that first.

### Autosave and saving

- Your work saves automatically about 1.5 seconds after you stop typing. The status next to **Save draft** shows **Saving…**, **Saved · …**, **Unsaved changes**, **Not saved - fix errors** or **Error** (with **Retry**).
- **Save draft** saves immediately.
- Steps with problems show a red number on the step button. **Next** will not move on until the highlighted errors on the current step are fixed.
- If the invitation is already live, the page reminds you: "This invitation is live - saved changes appear to guests right away."
- On wide screens a **Live preview** appears on the right; **Full preview** jumps to step 6.

### Unsaved-changes guard

If you try to leave the wizard while something is still unsaved, a box asks **Leave with unsaved changes?** with:

- **Stay** — go back to editing.
- **Leave without saving** — discard the latest changes.
- **Save and leave** — save first, then leave (only offered when there are no errors).

Your browser also warns you if you close or reload the tab with unsaved changes.

---

## 5. Recipes for each kind of invitation

All recipes follow the wizard in [section 4](#4-creating-an-invitation--the-6-step-wizard). Only the differences are listed here.

The built-in occasions are grouped as **Birthdays**, **Weddings**, **Family & Religious**, **Academic & Corporate** and **Other**. The 14 built-in templates are: Minimalist Elegance, Pastel Dream, Floral Romance, Modern Luxury, Classic Wedding, Garden Celebration, Little Princess, Little Gentleman, Whimsical Birthday, Black and Gold, Rustic Celebration, Modern Corporate, Tropical Celebration and Filipino Traditional Celebration.

### 5.1 First birthday or toddler birthday (Little Princess)

1. **New invitation** → **Template or blank**.
2. Occasion: **1st Birthday** (for a toddler's 2nd–6th birthday use **Kids Birthday**; there is also **7th Birthday**).
3. Design: **Little Princess** ("Blush pink, cream and gold with an envelope opener and music box"). For a boy, **Little Gentleman** is the matching design. Click **Continue**.
4. Event info: fill in **Celebrant name** (for example "Sofia"), **Hosted by** (for example "Mommy Anna & Daddy Mark"), date, time and venue.
5. Content: the 1st Birthday occasion recommends sections such as **Welcome message**, **Celebrant / couple profile**, **Timeline / milestones**, **Program / schedule**, **Photo gallery**, **Gift registry** and **Thank-you note**.
6. RSVP and publish as usual.

### 5.2 Adult birthday

1. Occasion: **Adult Birthday** (or **Milestone Birthday** for 30th, 40th, 50th and beyond).
2. Design: there is no template made only for adult birthdays. Good matches among the birthday templates are **Black and Gold** (made for Milestone Birthday) and **Modern Luxury**. Or choose **Blank design**.
3. Fill in **Celebrant name** and the rest of Event info.

### 5.3 Wedding (with the couple's names)

1. Occasion: **Wedding** (other wedding-group occasions: **Engagement Party**, **Bridal Shower**, **Save the Date**, **Wedding Anniversary**, **Renewal of Vows**).
2. Design: **Classic Wedding**, **Floral Romance**, **Minimalist Elegance** or **Rustic Celebration**.
3. Event info: because this is a wedding-group occasion, the card is called **The couple** with **Partner 1** and **Partner 2** instead of a celebrant name.
4. Content: weddings recommend **Love story**, **Entourage**, **Principal sponsors / godparents**, **Dress code**, **Gift registry**, **FAQ**, **Accommodation** and **Event hashtag**, among others.

### 5.4 Debut (18th birthday)

1. Occasion: **Debut (18th Birthday)**.
2. Design: **Modern Luxury** (made for debuts).
3. Content: debuts recommend **Entourage**, **Dress code**, **Monetary gift (e.g. GCash QR)** and **Event hashtag**. Use **Program / schedule** for the 18 roses, 18 candles and 18 treasures.

### 5.5 Baptism / Christening

1. Occasion: **Baptism / Christening** (group **Family & Religious**).
2. Design: there is **no template made specifically for baptisms**. The gallery will suggest **Pastel Dream** (a Family & Religious design made for baby showers). Click **Show all templates** for more, or choose **Blank design**.
3. Content: baptisms recommend **Parents**, **Principal sponsors / godparents** (ninongs and ninangs), **Bible verse / scripture** and **Program / schedule**.

### 5.6 Corporate event

1. Occasion: **Corporate Event** (others: **Conference / Seminar**, **Product Launch**, **Company Party**, **Graduation**, **Moving Up / Recognition**).
2. Design: **Modern Corporate**.
3. Content: corporate events recommend **Program / schedule**, **Dress code**, **FAQ**, **Transportation & parking** and **Contact the host**.
4. Consider **Only invited guests can reply** in step 5, or a **Private** invitation, for staff-only events.

### 5.7 A custom occasion (new event category)

If none of the occasions fit (for example a "Despedida"):

1. In step 1, click **Custom occasion**. (Or go to **Event categories** → **New category**.)
2. Fill in **Name**, choose a **Group** (this decides which templates are suggested), check the **Slug** (filled in for you; lowercase letters, numbers and dashes), add an optional **Description**, and tick the **recommended sections** you want new invitations of this type to start with.
3. Click **Create category**. The new occasion is selected automatically and shows "(custom)" next to its name.
4. Continue with a template or **Blank design**.

There is also a built-in **Custom Event** occasion ("Start from a blank structure") in the **Other** group if you do not want to create a new category.

---

## 6. Sections: add, hide, reorder and reuse

Sections are the blocks that make up an invitation page (cover, countdown, map, RSVP and so on). You manage them in wizard step 4, **Content**. There are 43 section types.

### Edit a section

Click a section's name to open it. Each section has a **Section heading** (leave it empty for no heading) and its own fields. Some sections show "Uses from Event info: …", meaning they display what you typed in step 2.

### Add a section

1. Click **Add section**.
2. Choose from **Recommended for this occasion**, **Your reusable sections** or **All sections**.
3. New sections are placed just before the **Footer**, so the footer stays last.

Some sections can only be added once; they show **Already added**.

### Hide or show a section

Click the eye icon on the section's row. Hidden sections show a **Hidden** badge. They stay saved but guests do not see them.

### Reorder sections

- Drag the handle (six dots) on the left of a row, **or**
- use the up and down arrows (on larger screens), **or**
- with a keyboard: focus the handle, press Space, use the arrow keys, then press Space again.

### Remove a section

Open the section and click **Remove section**. A message with **Undo** appears for a few seconds in case you change your mind.

### Reusable sections

Save a section you often use (an FAQ, a gift guide, an entourage list…) and insert it into other invitations.

1. Open the section and click **Save as reusable section**.
2. Give it a **Name** and click **Save**. A copy goes to your library; editing it later never changes this invitation.
3. In any invitation, click **Add section** and pick it under **Your reusable sections**. Inserting makes a copy.

Manage saved sections at **Reusable sections** (`/admin/sections`): rename or delete them. Deleting one does not affect invitations that already used a copy.

---

## 7. Design: colours, fonts and decoration

Wizard step 3, **Design**. Everything you change appears in the preview right away.

- **Colors** — start from a palette (including the palettes of all 14 templates), then fine-tune any colour with the colour picker or a colour code.
- **Typography** — choose a **font pairing**. Pairings are designed to work together, so this is all most people need. The 12 pairings include, for example, Great Vibes + Quicksand, Playfair Display + Lato and Cinzel + Raleway.
  - **Advanced typography** is folded away by default. Open it only if you need to: **Heading font**, **Body font** (or **From pairing**), **Body text size**, **Heading size**, **Heading letter-spacing**, **Heading weight**. **Reset to pairing defaults** removes your overrides.
- **Background** — **Solid**, **Gradient** (with **From**, **To** and **Angle**) or **Texture**.
- **Decoration & layout** — **Decorative elements**, **Borders / frames**, **Section cards**, **Opening screen**, decoration switches, **Button style** (**Solid**, **Pill**, **Outline**, **Soft**, **Ghost**), **Section spacing**, **Animation** (**None**, **Subtle**, **Lively**) and **Corner roundness**.

Guests who turn on "reduce motion" on their device never see animations, whatever you choose.

---

## 8. Media library: photos and videos

Address: `/admin/media`. Tabs: **Media library**, **Photos**, **Videos**, **Uploads**.

### Upload

1. Click **Upload** (or open the **Uploads** tab).
2. Drag files onto the box ("Drag photos or videos here") or click **Choose files**. You can add several at once; each shows its progress.

Accepted files:

- Photos: JPG, PNG, WebP, GIF or HEIC, up to 15 MB each. They are optimised automatically and **location (GPS) data is removed**.
- Videos: MP4, WebM or MOV, up to 50 MB each. Videos are uploaded as they are; keep them short.

You can also upload directly from inside an invitation: in a photo or video field, click **Choose photo** / **Choose video** and switch the **Source** to **Upload**.

### YouTube and Vimeo

1. Click **Add YouTube / Vimeo**.
2. Paste the **Video link** and click **Add video**.

The video stays on YouTube/Vimeo — nothing is uploaded. Guests see a thumbnail, and the video only loads when they press play.

### Details, captions and "where used"

Click a file to open its details. You can:

- edit the **Caption** and **Alt text (describes the image for screen readers)**, then **Save details**;
- **Copy link** or **Open** the file;
- see **Where it is used** — every invitation that uses the file.

### Crop and focal point

Cropping is done where the photo is used, so the same photo can be cropped differently in different places.

1. In the invitation (for example a cover photo field), click **Crop**.
2. In **Crop & position**, drag to position, pinch or use **Zoom**, and pick an aspect ratio (for example **Free**, **Cover 16:9**, **Square 1:1**).
3. Click **Apply crop**.

The original photo is always kept. The centre of the area you choose is used as the focal point, so the important part stays visible on different screen sizes.

### Replace a file

In the file's details, click **Replace file** and choose a new file. Every invitation that uses it now shows the new file. (Not available for YouTube/Vimeo links.)

### Delete (with protection)

- One file: open its details and click delete → **Delete file**.
- Several files: tick them, then **Delete selected**.

**Files used by active invitations cannot be deleted** — they are skipped and listed afterwards. Use inside trashed invitations does not block deletion. Deleting cannot be undone.

---

## 9. Guests and RSVPs

Address: `/admin/guests`. This page lists your invitations; click one to open its guest list (`/admin/guests/<invitation>`). Guest data is only visible to administrators.

Each invitation's guest page has three tabs: **Guest list**, **Responses** and **Report**, plus the buttons **Check-in** and **RSVP settings** (which opens wizard step 5).

### Add a guest

1. Click **Add guest**.
2. Fill in **Name** (required), and optionally **Email**, **Mobile**, **Allowed seats** ("How many people this invitation is for (including the guest)"), **Plus-one allowed (+1 seat)**, **Table**, **Seat**, **Group / family**, **Guest code** and **Notes (private)**.
3. Leave **Guest code** empty to have one generated. Click **Add guest**.

### Guest codes and personal links

- Every guest gets a short code of 8 letters and numbers (easily confused characters such as 0/O and 1/I/L are never used).
- The guest's **personal link** is the invitation link followed by `?g=` and their code, for example `…/invite/sofia-1st-birthday?g=AB7KQ2MX`.
- A personal link pre-fills the guest's details and uses their own seat limit.
- Copy it with the copy icon next to the code, or from the row menu: **Copy personal link** / **Open personal link**.
- Changing a guest's code later breaks the personal link you already sent.

### Import guests from a spreadsheet (CSV)

1. Click **Import CSV**.
2. Optional: click **Download a template** for a ready-made file.
3. Click **Choose CSV file**. The file needs one guest per row and a header row. Up to 2,000 guests at a time.
4. Match the columns: **Name** (required), **Email**, **Mobile / phone**, **Allowed seats**, **Plus-one allowed** (yes/no), **Table**, **Seat**, **Group / family**, **Guest code**, **Notes**. Columns can be in any order; set any you do not have to **- not in file -**.
5. Check the summary: **… ready**, **… with errors** and **… duplicate(s)** (duplicates are skipped). Rows with problems are listed by row number.
6. Click **Import … guest(s)**.

> From Excel: use **File → Save As → CSV UTF-8**. This keeps names with ñ, é and similar letters correct.

### Export to Excel

- **Guest list** tab → **Export (Excel CSV)** — the guest list including personal links.
- **Responses** tab → **Export (Excel CSV)** — all responses, including answers to custom questions.

The files open cleanly in Excel, including special characters.

### Filters, selection and bulk delete

Use the search box ("Search name, email, code, table…") and the filters **All statuses / Pending / Attending / Not attending / Maybe**, **Responded or not / Has responded / Not responded** and **All tables**. Tick guests to **Delete selected**.

Deleting a guest makes their personal link stop working. RSVPs they already sent are kept (detached from the guest list).

### Row menu (the "…" button on each guest)

**Edit guest**, **Record RSVP** / **Edit RSVP**, **Send invitation / QR**, **Copy personal link**, **Open personal link**, **Export personal data (JSON)**, **Delete guest**, **Erase all personal data…**

### Record an RSVP manually

For guests who reply by phone or in person:

1. Row menu → **Record RSVP** (or **Edit RSVP**).
2. Choose the **Response**, **Number of guests**, and fill in any other details (**Meal**, **Companions (one per line)**, **Dietary**, **Special requests**, **Message**).
3. Click **Save RSVP**. It is saved as a manual entry.

For someone who is not on the guest list, use the **Responses** tab → **Record RSVP (not on the list)**.

### Responses tab

Shows every reply, whether it came from a personal link ("Guest list: …") or the general **Public link**, and whether it was sent by the guest or recorded manually. Each response can be edited or deleted from its menu. Deleted responses disappear from lists, reports and exports (they remain in the activity log).

### Report tab

Shows **Invited guests**, **Attending**, **Declined**, **Maybe**, **Pending**, **Response rate**, **Total responses**, **Checked in**, plus **Meal preferences (people)** and **Dietary notes**.

### Check-in at the event

Address: `/admin/guests/<invitation>/check-in` (button **Check-in**). Works well on a phone or tablet at the door.

1. Search by **Name, guest code or table**.
2. Adjust the party size with the minus and plus buttons if fewer or more people arrived.
3. Tap **Check in**. Tap **Undo** to reverse it.

The top right shows how many people have arrived compared with how many are expected.

---

## 10. Public vs private invitations

You choose this in step 2, **Visibility**.

|                           | **Public - anyone with the link**                      | **Private**                                                                              |
| ------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Who can open it           | Anyone with the link                                   | Only guests with their personal link (`?g=CODE`)                                         |
| Without a code            | The invitation opens                                   | The guest sees **This is a private invitation** and is asked to open their personal link |
| Wrong code                | —                                                      | **This personal link isn't valid**                                                       |
| RSVP                      | Anyone, unless **Only invited guests can reply** is on | Always needs a guest code                                                                |
| Link preview in chat apps | Title, date and picture                                | A generic "You're invited" preview with no names or details                              |

Private invitations are marked with a **Private** badge in the invitations list. To send a private invitation, you must add guests first and send each guest their personal link.

---

## 11. Sharing and QR codes

### Share & QR code card (step 6)

In **Preview & publish**, the **Share & QR code** card shows a QR code for the public link.

- **QR colour** — **Black**, **Navy**, **Wine** or **Forest**.
- **PNG (1024 px)** — download a picture file (good for chat and social media).
- **SVG (print)** — download a file that stays sharp at any size (good for printing).

The QR code is made on your device and includes the white border scanners need. Print it at least 2.5 cm (1 inch) wide.

Click **Share invitation…** to open the share dialog. The same dialog is available from the invitations list: row menu → **Share & QR code**.

### Share dialog

1. **Invitation link** — click **Copy link**. On phones, **Share…** opens your phone's own share menu.
2. **Message** — a ready-made message you can edit, with **Copy message**.
3. **Send with** — **Messenger**, **Facebook**, **WhatsApp**, **Viber**, **SMS**, **Email**, **Telegram**, **X**.
4. **QR code** — the same downloads as above.

Notes:

- Messenger opens the app on phones and the Facebook share dialog on computers.
- Viber needs the Viber app on that device.
- If the invitation is not published yet, the dialog warns you that guests will see "not available".

### Sending a personal invitation to one guest

1. Guest list → row menu → **Send invitation / QR**.
2. The dialog is titled **Send invitation to …** and uses that guest's personal link.
3. Choose a **Message template**: **Warm**, **Formal**, **Short** or **RSVP reminder**. The message includes the guest's name and "Seats reserved for you: …". Edit it if you like.
4. Click a **Send with** button. **SMS** and **Email** are addressed to the guest's mobile number or email when you entered them.
5. Or download a QR code that opens this guest's personal link.

> The studio does not send these messages for you. Each button opens the app (Messenger, WhatsApp, your email program…) with the message ready, and you press send there.

---

## 12. Link previews (Messenger, Facebook, Viber, WhatsApp)

When you paste the invitation link into a chat app, it shows a small card with a title, date and picture. Because the site is a simple static website, these preview cards are prepared ahead of time by an automatic site build.

The **Link preview status** card in step 6 tells you honestly where things stand:

- **Created automatically after you publish.** — the invitation is not published yet.
- **Preview page is live** — the preview card is ready.
- **Not generated yet. Link previews refresh automatically within about 30 minutes.**
- For **private** invitations: "apps show a generic 'You're invited' preview with no names or details."
- **Last site build** — when the site was last rebuilt.
- **Instant refresh** — **On** or **Not set up**.

**How fast do previews update?**

- **Normally: within about 30 minutes**, by a scheduled automatic rebuild.
- **Instantly (usually 1–3 minutes): only if the site owner has added the secret `GITHUB_DISPATCH_TOKEN`** to the Supabase Edge Function secrets. When it is set up, **Instant refresh** shows **On**, publishing starts a refresh by itself, and a **Refresh link preview now** button appears.

> Chat apps also remember previews they have already seen. If a preview looks old after the site has refreshed, that is the app's own memory, not the studio.

---

## 13. Wishes wall

Guests can leave short wishes (up to 500 characters) on the invitation. **Nothing appears publicly until you approve it.**

### Turn it on

1. In wizard step 4, click **Add section** and choose **Wishes wall** (it can be added once).
2. Keep **Let guests send new wishes** switched on. Switch it off later to close the wall but keep showing approved wishes.
3. Publish.

### Approve, hide or delete wishes

Address: `/admin/wishes` (**Guests → Wishes**).

1. Use the **Show** filter: **Waiting**, **Approved**, **Hidden** or **All**.
2. For each wish:
   - **Approve** — it becomes visible on the invitation.
   - **Hide** — it stays private (you can approve it later).
   - **Delete** → **Delete wish** — removes it permanently. This cannot be undone.

You also get a notification for every new wish ("New wish from …").

---

## 14. Notifications

Address: `/admin/notifications` (or the bell icon).

Notifications are created for new and updated RSVPs and for new wishes. Test RSVPs never create notifications.

- **Show**: **All** or **Unread**.
- **Open** goes to the related page; **Mark read** marks one; **Mark all as read** marks all.

**Email notifications are not sent unless email has been configured** — see [Email notifications](#email-notifications). Without it, you only see notifications inside the studio.

---

## 15. Archive, trash, restore and permanent delete

Address: `/admin/invitations`, (**My events**) with the tabs **All**, **Drafts**, **Live** (published), **Upcoming**, **Archived** and **Trash**. Search ("Search by title or link"), filter by category and event date, and sort (**Recently edited**, **Newest first**, **Event date (soonest)**, **Event date (latest)**, **Title A–Z**).

Each invitation has **Edit** and a "…" menu with: **Preview** / **View live page**, **Share & QR code**, **Duplicate**, **Archive** / **Restore from archive**, **Move to trash** and (for drafts only) **Delete permanently**.

| Action                                      | What happens                                                                                                                           | How to undo                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Archive**                                 | Taken offline and kept under **Archived**.                                                                                             | **Restore from archive** brings it back **as a draft** (publish again if needed). |
| **Move to trash**                           | Hidden from guests and moved to **Trash** (`/admin/trash`).                                                                            | In **Trash**, click **Restore**. It goes back to its previous status.             |
| **Delete permanently** / **Delete forever** | The invitation and everything in it (sections, program, guests and RSVPs) are deleted. You must type the invitation's link to confirm. | **Cannot be undone** — only a backup can bring it back.                           |

To permanently delete a published invitation, first **Move to trash**, then use **Delete forever** in the Trash. The trash is not emptied automatically.

**Upcoming events** (`/admin/upcoming`) lists published invitations whose event has not started yet, soonest first.

---

## 16. Backup and recovery

Address: `/admin/backup` (account menu → **Backup**).

> **Important:** this site runs on the Supabase **Free plan**, which has **no automatic backups** you can download or restore. **The backup you download here _is_ the backup.** Download one regularly — for example after adding guests, after RSVPs come in, and before big changes.

### Download a backup

1. In **Download backup**, choose the options:
   - **Include media files (ZIP)** — adds every uploaded photo, video and thumbnail. Larger and slower. The page estimates the size; for large libraries use a computer, not a phone.
   - **Include activity log** — for your records only; it is never restored.
2. Click **Download backup**. Without media you get a **JSON** file; with media you get a **ZIP** file.

The page remembers when you last downloaded a backup on this device.

> **Keep backups private.** They contain guests' names, emails, phone numbers and RSVP answers (Data Privacy Act, RA 10173). Store them only on encrypted storage you control, never send them by chat or email, and delete old copies you no longer need.

### Recover archived or trashed invitations (no backup needed)

The **Recover archived & trashed invitations** card links to **Archived** and **Trash** with their counts. Archived and trashed invitations are still in the database. **Only permanently deleted invitations need a backup.**

### Restore from a backup

1. In **Restore from backup**, choose your **Backup file (.json or .zip)**.
2. Nothing is changed yet. You first see a preview:
   - **What is in this backup** — for each kind of data: **In file**, **Already here**, **Missing (new)** and **Conflicts**.
   - **Invitations in this backup**, each marked **still here** or **missing**.
3. Under **How should the backup be restored?**, choose one:
   - **Only add what is missing (recommended)** — items that are still here are left exactly as they are; anything deleted comes back as it was in the backup.
   - **Replace existing items with the backup** — items still here are changed back to how they were in the backup. Changes made since the backup are lost; items created after the backup are kept. **You must type `overwrite` to confirm.**
   - **Restore invitations as new copies** — every invitation in the backup is added again as a new **draft** whose address ends in **-restored**, with its guests, RSVPs and wishes. Guests get **new codes**, so old personal links do not open the copy. Nothing existing is changed.
4. Click **Restore backup**.
5. A summary shows what was added, replaced, left unchanged or skipped. New copies are listed under **New draft copies**.

Good to know:

- "Conflicts" are items that clash with something already here (for example the same web address or guest code). They are skipped; everything else is restored.
- If the restore fails, nothing is changed.
- Photos and videos are only restored from a **ZIP** backup that includes media files.
- Admin accounts, notifications and the activity log are never restored.

---

## 17. Settings: email, privacy, data retention and sign-in security

Address: `/admin/settings`.

### Email notifications

Shows **Configured** or **Not configured**.

**Out of the box, email is not configured and no emails are sent.** New RSVPs still appear under Notifications and in Guests.

To switch emails on, the site owner must:

1. Create an account at resend.com and verify a sending domain (or sender address).
2. Create an API key.
3. Add two secrets to the Supabase project (Edge Functions → Secrets): `RESEND_API_KEY` and `RSVP_EMAIL_FROM` (for example `My Special Day <rsvp@yourdomain.com>`).

Once configured, every new RSVP is emailed to all active administrators, and guests receive a confirmation when the invitation has **Email guests a confirmation** turned on and they entered an email.

### Guest privacy (RA 10173)

A summary of how guest data is protected: only signed-in administrators can read guest lists and RSVPs; guests can only see and change their own answer; every RSVP form shows a privacy notice and needs consent; IP addresses are never stored (only a scrambled value used to stop abuse); photo location data is removed.

Guests can read the public **privacy notice** at `/privacy` (https://myspecialdayinvitation.github.io/invitation-platform/privacy). It is also linked from the "not available" pages.

### Handling a guest's privacy request

From the guest list row menu:

- **Export personal data (JSON)** — downloads everything stored about that guest (`guest-data-<code>.json`). Use this when a guest asks for a copy of their data.
- **Erase all personal data…** → **Erase permanently** — permanently deletes the guest, their RSVP answers and wishes, and removes their name from the activity log. Use this for a deletion request. **Export first if they also asked for a copy. This cannot be undone.**

### Data retention

Keep guest personal data only as long as needed.

1. Enter **Days after the event** (default 90).
2. Click **Check what would be removed**. Nothing is removed yet; you see how many events, guests, RSVPs and wishes would be affected.
3. If you agree, click **Remove this guest data…**, then **Remove permanently**.

This removes names, emails, phone numbers, notes, RSVP answers and wishes of events that ended more than that many days ago. Attendance counts stay, so old reports still add up. **It only runs when you click it** — there is no automatic schedule. Download a backup first if you must keep records for a while.

### Sign out on all devices

In **Sessions & sign-in**, click **Sign out on all devices** → **Sign out everywhere**. Every browser where you are signed in, including this one, will need to sign in again. Use this if you lost a phone or used a shared computer, then change your password with **Forgot password?**.

### Backups (export / restore)

A shortcut to **Open Backup & recovery**.

---

## 18. Templates, design library, categories and activity log

- **Templates** (`/admin/templates`) — browse the 14 built-in templates and your own. **Use template** starts a new invitation; **Preview** opens a full sample. Your own templates (made with **Save as template**) can be edited (name, description, category, **Show in the template picker**) or deleted. Built-in templates cannot be edited or deleted.
- **Design library** (`/admin/design`) — a reference of **Design themes**, **Color palettes**, **Font pairings** and **Decorative styles**. You apply them in wizard step 3.
- **Event categories** (`/admin/categories`) — **New category**, **Edit** and **Delete**. Built-in categories cannot be deleted, and only their description and recommended sections can be changed. A category used by an invitation or template cannot be deleted.
- **Activity log** (`/admin/activity`) — every change to invitations, guests, RSVPs and categories is recorded automatically and cannot be edited.

---

## 19. What is not built or not switched on yet

To avoid surprises, here is what the studio does **not** do today:

- **Email** is not sent until the site owner adds the Resend secrets (see [Email notifications](#email-notifications)).
- **Instant link-preview refresh** needs the `GITHUB_DISPATCH_TOKEN` secret. Without it, previews refresh within about 30 minutes.
- **Messages to guests are not sent automatically.** Share buttons open the chat or email app; you press send.
- **No automatic backups.** You must download backups yourself.
- **Data retention is manual.** It only runs when you click it.
- **Trash is not emptied automatically.**
- **No "change password" screen** inside the studio; use **Forgot password?**.
- **No baptism-specific template** among the 14 built-in templates (see [section 5.5](#55-baptism--christening)).

---

## 20. Troubleshooting and FAQ

**I can't sign in.**
Check the email and password (use the eye icon). If you forgot the password, use **Forgot password?**. Only invited administrators can sign in; ask the site owner to invite you.

**The reset link says "This link can't be used".**
It has expired (after one hour), was already used, or was copied incompletely. Request a new one.

**The Publish button is greyed out.**
Read the yellow list in the **Publish** card. Usually the event date/time is missing, there is no visible section, or an error needs fixing (look for red numbers on the step buttons). Archived invitations must be restored from **Archived** first.

**"This link is already used by another invitation."**
Choose a different **Invitation link** in step 2.

**My changes say "Not saved - fix errors".**
Something on one of the steps is invalid. Look for the red number on the step buttons, open that step and fix the highlighted field.

**Guests say the invitation is "not available".**
It is not published yet, it was archived or moved to the trash, or the link was mistyped. Check its status in **Invitations**.

**A guest sees "This is a private invitation".**
The invitation is **Private** and they opened the general link. Send them their personal link (**Send invitation / QR** or **Copy personal link**).

**A guest sees "This personal link isn't valid".**
The code in their link is wrong or incomplete, or you changed or deleted that guest. Send the link again from the guest list.

**The map pin is in the wrong place.**
Paste the full Google Maps link from your browser's address bar (not a short `maps.app.goo.gl` link), or use **Set coordinates manually**.

**My test RSVPs appear in the report.**
They don't — test answers are never counted. If you see a reply, it was sent from the real public page. Remove it from the **Responses** tab.

**I didn't get an email for a new RSVP.**
Email is not configured unless **Settings → Email notifications** shows **Configured**. Check **Notifications** (bell icon) instead.

**The link preview in Messenger/Facebook is missing or old.**
Wait about 30 minutes after publishing (or 1–3 minutes if **Instant refresh** is **On**). Chat apps may also remember an older preview for a while. Private invitations always show a generic preview by design.

**Previews stopped refreshing altogether.**
GitHub pauses scheduled automatic builds when the code repository has had no activity for 60 days. Ask the site owner to re-enable the scheduled workflow, or to set up `GITHUB_DISPATCH_TOKEN` for instant refresh.

**I can't delete a photo.**
It is used by an active invitation. Open the photo's details, check **Where it is used**, and remove it from those invitations first.

**My CSV import shows errors or strange characters.**
Make sure the file has a header row and a **Name** column. Save from Excel as **CSV UTF-8**. Duplicates are skipped on purpose.

**A guest asked us to delete their data.**
Guest list → row menu → **Export personal data (JSON)** (if they want a copy), then **Erase all personal data…**.

**I deleted an invitation by mistake.**
If you used **Move to trash**, restore it from **Trash**. If you used **Delete forever**, restore it from a backup at **Backup & recovery** with **Only add what is missing (recommended)**.

**Can I restore an old version without losing today's invitation?**
Yes: restore with **Restore invitations as new copies**. You get a separate draft ending in "-restored" and nothing existing changes. Note that guests in the copy have new codes.

**Do I need to make backups if Supabase keeps my data?**
Yes. The free plan has no downloadable automatic backups, and even paid-plan backups never include uploaded photos. Download a backup regularly and include media files now and then.
