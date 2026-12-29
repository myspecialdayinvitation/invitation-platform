import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { sql } from './support/localSupabase';
import {
  cleanupE2eData,
  expectSaved,
  guestContext,
  invitationIdBySlug,
  sectionOrder,
  seedInvitation,
} from './support/invitations';

/**
 * QA scenarios for M3/M4 (desktop). Runs against the LOCAL Supabase stack only.
 */

test.beforeAll(() => cleanupE2eData());
test.afterAll(() => cleanupE2eData());

test.beforeEach(async ({ page }) => {
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
});

async function startNew(page: Page, category: RegExp, design: { template?: string; blank?: boolean }) {
  await page.goto('admin/invitations/new');
  await page.getByRole('radio', { name: category }).click();
  if (design.blank) await page.getByRole('button', { name: /Blank design/ }).click();
  else await page.getByRole('button', { name: `Use template ${design.template}` }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/admin\/invitations\/[0-9a-f-]{36}\/edit\?step=event/);
  return page.url().match(/invitations\/([0-9a-f-]{36})\//)![1]!;
}

async function fillBasics(page: Page, title: string, slug: string) {
  await page.getByLabel('Invitation title').fill(title);
  await page.getByLabel('Invitation link').fill(slug);
  await expect(page.getByText(`Available · /invite/${slug}`)).toBeVisible();
}

test('create a toddler (1st) birthday from the Little Princess template', async ({ page }) => {
  const id = await startNew(page, /^1st Birthday/, { template: 'Little Princess' });
  await fillBasics(page, 'E2E Sofia Turns One', 'e2e-sofia-one');
  await page.getByLabel('Celebrant name').fill('Sofia');
  await expect(page.getByLabel('Partner 1')).toHaveCount(0);
  await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Manila');
  await page.getByLabel('Starts').fill('2027-02-14T15:00');
  await page.getByLabel('Ends (optional)').fill('2027-02-14T19:00');
  await page.getByLabel('Venue name').fill('The Garden Pavilion');
  await page
    .getByLabel('Google Maps link')
    .fill('https://www.google.com/maps/place/Garden/@14.5547,121.0244,17z');
  await expect(page.getByText('Pin: 14.5547, 121.0244')).toBeVisible();
  await expectSaved(page);

  const row = sql(
    `select i.slug, d.celebrant_name, d.start_at at time zone 'UTC', d.time_zone, d.latitude, t.options->>'ornament'
     from public.invitations i join public.event_details d on d.invitation_id = i.id
     join public.theme_settings t on t.invitation_id = i.id where i.id = '${id}';`,
  );
  expect(row).toBe('e2e-sofia-one|Sofia|2027-02-14 07:00:00|Asia/Manila|14.554700|crown');
  expect(sectionOrder(id)[0]).toBe('cover');

  // walk the remaining steps
  for (const step of ['Design', 'Content', 'RSVP', 'Preview & publish']) {
    await page.getByRole('button', { name: `Next: ${step}` }).click();
  }
  await expect(page.getByTestId('preview-frame')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Public link' })).toHaveValue(
    'https://myspecialdayinvitation.github.io/invitation-platform/invite/e2e-sofia-one',
  );
  await expect(page.getByRole('heading', { name: 'Test RSVP' })).toBeVisible();
});

test('create an adult birthday from a blank design', async ({ page }) => {
  const id = await startNew(page, /^Adult Birthday/, { blank: true });
  await fillBasics(page, 'E2E Marco at 40', 'e2e-marco-40');
  await page.getByLabel('Celebrant name').fill('Marco');
  await page.getByLabel('Starts').fill('2027-05-01T19:00');
  await expectSaved(page);
  const types = sectionOrder(id);
  expect(types.at(-1)).toBe('footer');
  expect(types).not.toContain('map'); // venue section already includes the map
  expect(sql(`select template_id is null from public.invitations where id = '${id}';`)).toBe('t');
});

test('create a wedding (couple names) in another time zone', async ({ page }) => {
  const id = await startNew(page, /^Wedding$/, { template: 'Classic Wedding' });
  await fillBasics(page, 'E2E Ana and Ben', 'e2e-ana-ben');
  await expect(page.getByLabel('Celebrant name')).toHaveCount(0);
  await page.getByLabel('Partner 1').fill('Ana');
  await page.getByLabel('Partner 2').fill('Ben');
  await page.getByLabel('Starts').fill('2027-07-04T18:30');
  await page.getByLabel('Time zone').selectOption('America/New_York');
  await expectSaved(page);
  // wall time is kept when switching the zone: 18:30 New York (EDT) = 22:30 UTC
  expect(
    sql(`select couple_name_1 || '&' || couple_name_2 || '|' || (start_at at time zone 'UTC')
         from public.event_details where invitation_id = '${id}';`),
  ).toBe('Ana&Ben|2027-07-04 22:30:00');
});

test('create a custom occasion, then an invitation for it', async ({ page }) => {
  await page.goto('admin/invitations/new');
  await page.getByRole('button', { name: 'Custom occasion' }).click();
  const dialog = page.getByRole('dialog', { name: 'New category' });
  await dialog.getByLabel('Name').fill('E2E Retirement Party');
  await dialog.getByLabel('Group').selectOption('other');
  await dialog.getByRole('button', { name: 'Create category' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('radio', { name: /^E2E Retirement Party/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('button', { name: /Blank design/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/step=event/);
  await fillBasics(page, 'E2E Retirement of Tita Linda', 'e2e-retirement');
  await expectSaved(page);
  expect(
    sql(`select c.slug from public.invitations i join public.event_categories c on c.id = i.category_id
         where i.slug = 'e2e-retirement';`),
  ).toBe('e2e-retirement-party');
});

test('duplicate an invitation (guests and RSVPs are never copied)', async ({ page }) => {
  const src = seedInvitation({ slug: 'e2e-dup-src', title: 'E2E Dup Source', status: 'published' });
  sql(`insert into public.guests (invitation_id, name, code) values ('${src}', 'Guest A', 'E2EDUP01');
       insert into public.rsvp_responses (invitation_id, respondent_name, attendance) values ('${src}', 'Guest A', 'accept');`);
  await page.goto('admin/invitations?q=E2E%20Dup');
  const row = page.locator('[data-testid="invitation-row"][data-slug="e2e-dup-src"]');
  await row.getByRole('button', { name: 'More actions for E2E Dup Source' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Duplicate invitation' });
  await dialog.getByLabel('Link for the copy').fill('e2e-dup-copy');
  await dialog.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page).toHaveURL(/\/edit/);
  const copy = invitationIdBySlug('e2e-dup-copy');
  expect(sql(`select status || '|' || title from public.invitations where id = '${copy}';`)).toBe(
    'draft|E2E Dup Source (Copy)',
  );
  expect(sectionOrder(copy)).toEqual(sectionOrder(src));
  expect(sql(`select count(*) from public.guests where invitation_id = '${copy}';`)).toBe('0');
  expect(sql(`select count(*) from public.rsvp_responses where invitation_id = '${copy}';`)).toBe('0');
  expect(sql(`select count(*) from public.guests where invitation_id = '${src}';`)).toBe('1');
});

test('rearrange, hide and add sections (mouse-free) and they persist', async ({ page }) => {
  const id = seedInvitation({ slug: 'e2e-reorder', title: 'E2E Reorder' });
  await page.goto(`admin/invitations/${id}/edit?step=content`);
  await page.getByRole('button', { name: 'Move Invitation message down' }).click();
  // keyboard drag & drop (dnd-kit): focus handle, Space, ArrowUp, Space
  const handle = page.getByRole('button', { name: 'Reorder Date & time' });
  await handle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Hide Hero banner' }).click();
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByRole('dialog', { name: 'Add a section' }).getByRole('button', { name: 'Add FAQ' }).click();
  await expectSaved(page);
  // start: hero,welcome,countdown,event_details,footer -> welcome down -> event_details up one
  expect(sectionOrder(id)).toEqual(['hero', 'countdown', 'event_details', 'welcome', 'faq', 'footer']);
  expect(
    sql(`select is_visible from public.invitation_sections where invitation_id = '${id}' and type = 'hero';`),
  ).toBe('f');
});

test('autosave, Save draft and the unsaved-changes guard', async ({ page }) => {
  const id = seedInvitation({ slug: 'e2e-autosave', title: 'E2E Autosave' });
  await page.goto(`admin/invitations/${id}/edit?step=event`);
  await page.getByLabel('Invitation title').fill('E2E Autosave edited');
  await expect(page.getByTestId('autosave-status')).toHaveAttribute('data-status', /dirty|saving/);
  await expectSaved(page);
  expect(sql(`select title from public.invitations where id = '${id}';`)).toBe('E2E Autosave edited');

  // explicit save (hosts and contact details live under "More options")
  await page.getByRole('button', { name: /More options/ }).click();
  await page.getByLabel('Hosted by').fill('Mommy and Daddy');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved', { exact: true })).toBeVisible();
  expect(sql(`select host_names from public.event_details where invitation_id = '${id}';`)).toBe(
    'Mommy and Daddy',
  );

  // invalid data is never saved
  await page.getByLabel('Contact email').fill('not-an-email');
  await expect(page.getByTestId('autosave-status')).toHaveAttribute('data-status', 'invalid');
  await expect(page.getByText('Enter a valid email')).toBeVisible();
  await page.getByLabel('Contact email').fill('');

  // guard on in-app navigation with pending changes
  await page.getByLabel('Invitation title').fill('E2E Autosave pending');
  await page.getByRole('link', { name: 'My events', exact: true }).first().click();
  const guard = page.getByRole('dialog', { name: 'Leave with unsaved changes?' });
  await expect(guard).toBeVisible();
  await guard.getByRole('button', { name: 'Save and leave' }).click();
  await expect(page).toHaveURL(/\/admin\/invitations$/);
  expect(sql(`select title from public.invitations where id = '${id}';`)).toBe('E2E Autosave pending');
});

test('publish, then open /invite/<slug> as an anonymous guest', async ({ page, browser }) => {
  const id = seedInvitation({ slug: 'e2e-publish', title: 'E2E Publish', celebrant: 'Lia' });
  const anon = await guestContext(browser);
  const guest = await anon.newPage();

  // draft -> friendly not-found for guests
  await guest.goto('invite/e2e-publish');
  await expect(guest.getByRole('heading', { name: 'This invitation isn’t available' })).toBeVisible();

  await page.goto(`admin/invitations/${id}/edit?step=publish`);
  await page.getByRole('button', { name: 'Publish invitation' }).click();
  await expect(page.getByText('Published! Your invitation is live.')).toBeVisible();
  expect(sql(`select status, published_at is not null from public.invitations where id = '${id}';`)).toBe(
    'published|t',
  );

  await guest.reload();
  await expect(guest.getByTestId('invitation')).toBeVisible();
  await expect(guest.getByTestId('invitation')).toHaveAttribute('data-mode', 'public');
  await expect(guest.getByText('Lia').first()).toBeVisible();
  // placeholders (features not built yet) never leak to guests
  await expect(guest.locator('[data-testid^="placeholder-"]')).toHaveCount(0);

  // unpublish hides it again
  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('Unpublished.')).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole('heading', { name: 'This invitation isn’t available' })).toBeVisible();
  await anon.close();
});

test('countdown is accurate (event time zone, live seconds)', async ({ browser }) => {
  seedInvitation({
    slug: 'e2e-countdown',
    title: 'E2E Countdown',
    status: 'published',
    timeZone: 'America/New_York',
    startAt: `${sql(`select to_char((now() + interval '2 days 5 hours 30 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`)}`,
  });
  const ctx = await guestContext(browser, { timezoneId: 'Asia/Tokyo' }); // guest elsewhere
  const guest = await ctx.newPage();
  await guest.goto('invite/e2e-countdown');
  await guest.getByTestId('open-invitation').click(); // card & envelope opening
  const cd = guest.getByTestId('countdown');
  await expect(cd).toHaveAttribute('data-phase', 'upcoming');
  await expect(cd.locator('[data-unit="days"]')).toHaveText(/^0?2$/);
  await expect(cd.locator('[data-unit="hours"]')).toHaveText(/^0?5$/);
  await expect(cd.locator('[data-unit="minutes"]')).toHaveText(/^(29|30)$/);
  const s1 = await cd.locator('[data-unit="seconds"]').textContent();
  await guest.waitForTimeout(2100);
  const s2 = await cd.locator('[data-unit="seconds"]').textContent();
  expect(s1).not.toBe(s2);
  await ctx.close();
});

test('archive and restore; trash and permanent delete', async ({ page }) => {
  seedInvitation({ slug: 'e2e-archive', title: 'E2E Archive Me', status: 'published' });
  await page.goto('admin/invitations?q=E2E%20Archive');
  const row = () => page.locator('[data-testid="invitation-row"][data-slug="e2e-archive"]');
  await row().getByRole('button', { name: 'More actions for E2E Archive Me' }).click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await page
    .getByRole('dialog', { name: 'Archive invitation?' })
    .getByRole('button', { name: 'Archive' })
    .click();
  await expect(page.getByText('Archived “E2E Archive Me”')).toBeVisible();
  expect(sql(`select status from public.invitations where slug = 'e2e-archive';`)).toBe('archived');

  await page.getByRole('link', { name: 'Archived', exact: true }).click();
  await expect(row()).toContainText('Archived');
  await row().getByRole('button', { name: 'More actions for E2E Archive Me' }).click();
  await page.getByRole('menuitem', { name: 'Restore from archive' }).click();
  await expect(page.getByText('“E2E Archive Me” restored as a draft')).toBeVisible();
  expect(sql(`select status from public.invitations where slug = 'e2e-archive';`)).toBe('draft');

  // trash -> restore -> trash -> delete forever (typed confirmation)
  await page.getByRole('link', { name: 'All', exact: true }).click();
  await page.goto('admin/invitations?q=E2E%20Archive');
  await row().getByRole('button', { name: 'More actions for E2E Archive Me' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  await page
    .getByRole('dialog', { name: 'Move to trash?' })
    .getByRole('button', { name: 'Move to trash' })
    .click();
  await expect(page.getByText('Moved “E2E Archive Me” to the trash')).toBeVisible();
  await page.goto('admin/trash');
  await row().getByRole('button', { name: 'Restore E2E Archive Me' }).click();
  await expect(page.getByText('Restored “E2E Archive Me”')).toBeVisible();
  expect(sql(`select deleted_at is null from public.invitations where slug = 'e2e-archive';`)).toBe('t');

  sql(`update public.invitations set deleted_at = now() where slug = 'e2e-archive';`);
  await page.reload();
  await row().getByRole('button', { name: 'Delete E2E Archive Me permanently' }).click();
  const dlg = page.getByRole('dialog', { name: 'Delete permanently?' });
  await expect(dlg.getByRole('button', { name: 'Delete forever' })).toBeDisabled();
  await dlg.getByLabel('Type e2e-archive to confirm').fill('e2e-archive');
  await dlg.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.getByText('Deleted “E2E Archive Me” permanently')).toBeVisible();
  expect(sql(`select count(*) from public.invitations where slug = 'e2e-archive';`)).toBe('0');
});

test('data isolation: editing invitation A never changes invitation B', async ({ page }) => {
  const a = seedInvitation({ slug: 'e2e-iso-a', title: 'E2E Iso A', celebrant: 'Alpha' });
  const b = seedInvitation({ slug: 'e2e-iso-b', title: 'E2E Iso B', celebrant: 'Bravo' });
  const before = sql(
    `select row_to_json(x)::text from (select i.title, d.*, t.palette, (select json_agg(s order by s.sort_order) from public.invitation_sections s where s.invitation_id = i.id) secs
     from public.invitations i join public.event_details d on d.invitation_id = i.id join public.theme_settings t on t.invitation_id = i.id
     where i.id = '${b}') x;`,
  );
  await page.goto(`admin/invitations/${a}/edit?step=event`);
  await page.getByLabel('Celebrant name').fill('Alpha Changed');
  await page.getByRole('button', { name: /^Next: Design/ }).click();
  await page.getByRole('radio', { name: /Midnight & gold/ }).click();
  await page.getByRole('button', { name: /^Next: Content/ }).click();
  await page.getByRole('button', { name: 'Move Invitation message down' }).click();
  await expectSaved(page);
  expect(sql(`select celebrant_name from public.event_details where invitation_id = '${a}';`)).toBe(
    'Alpha Changed',
  );
  const after = sql(
    `select row_to_json(x)::text from (select i.title, d.*, t.palette, (select json_agg(s order by s.sort_order) from public.invitation_sections s where s.invitation_id = i.id) secs
     from public.invitations i join public.event_details d on d.invitation_id = i.id join public.theme_settings t on t.invitation_id = i.id
     where i.id = '${b}') x;`,
  );
  expect(after).toBe(before);
});

test('templates gallery, save as template and reusable sections', async ({ page }) => {
  const id = seedInvitation({ slug: 'e2e-tpl-src', title: 'E2E Template Source' });
  await page.goto(`admin/invitations/${id}/edit?step=publish`);
  await page.getByRole('button', { name: 'Save as template' }).click();
  const dlg = page.getByRole('dialog', { name: 'Save as template' });
  await dlg.getByLabel('Template name').fill('E2E My Template');
  await dlg.getByRole('button', { name: 'Save template' }).click();
  await expect(page.getByText('Saved template “E2E My Template”')).toBeVisible();
  expect(
    sql(
      `select is_system::text || '|' || jsonb_array_length(sections_json) from public.templates where name = 'E2E My Template';`,
    ),
  ).toBe('false|5');

  await page.goto('admin/templates');
  await expect(page.getByTestId('template-tile')).toHaveCount(15);
  await page.getByLabel('Filter by type').selectOption('custom');
  await expect(page.getByTestId('template-tile')).toHaveCount(1);

  // reusable section: save FAQ from the builder, then insert it elsewhere
  await page.goto(`admin/invitations/${id}/edit?step=content`);
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByRole('dialog', { name: 'Add a section' }).getByRole('button', { name: 'Add FAQ' }).click();
  await page.getByRole('button', { name: 'Save as reusable section' }).click();
  const sn = page.getByRole('dialog', { name: 'Save as reusable section' });
  await sn.getByLabel('Name').fill('E2E Standard FAQ');
  await sn.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved “E2E Standard FAQ” to reusable sections')).toBeVisible();
  await page.goto('admin/sections');
  await expect(page.getByTestId('snippet-row').filter({ hasText: 'E2E Standard FAQ' })).toBeVisible();
});
