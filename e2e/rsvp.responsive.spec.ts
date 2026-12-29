import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';
import { sql } from './support/localSupabase';

/** Mobile (Pixel 7): guests RSVP on phones; hosts check guests in on phones. */
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => cleanupE2eData());
test.afterAll(() => cleanupE2eData());

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

function seed() {
  const id = seedInvitation({
    slug: 'e2e-rsvp-mobile',
    title: 'E2E Mobile RSVP',
    status: 'published',
    sections: ['hero', 'rsvp'],
  });
  sql(`update public.rsvp_settings set max_per_guest = 3, collect_phone = true where invitation_id = '${id}';
       insert into public.guests (invitation_id, name, code, allowed_seats) values ('${id}', 'Mobile Guest', 'E2EMOB22', 2);`);
  return id;
}

test('mobile: guest RSVPs with a personal link', async ({ browser }) => {
  cleanupE2eData();
  const id = seed();
  const ctx = await guestContext(browser);
  const page = await ctx.newPage();
  await page.goto('invite/e2e-rsvp-mobile?g=E2EMOB22');
  // sealed envelope -> card; on phones the RSVP form opens as a bottom sheet
  await page.getByTestId('open-invitation').click();
  await page.getByTestId('sticky-bar').getByRole('button', { name: 'RSVP' }).click();
  await expect(page.getByRole('dialog', { name: 'RSVP' })).toBeVisible();
  await expect(page.getByTestId('rsvp-form')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Full name')).toHaveValue('Mobile Guest');
  await noHorizontalScroll(page);
  await page.getByLabel('Joyfully accept').check();
  await page.getByLabel(/number of guests/i).selectOption('2');
  await page.getByLabel('Mobile number (optional)').fill('+63 917 000 1111');
  await page.getByLabel(/I agree to the privacy notice/).check();
  await page.waitForTimeout(2600);
  await page.getByRole('button', { name: /send rsvp/i }).click();
  await expect(page.getByTestId('rsvp-confirmation')).toContainText('Attending');
  await noHorizontalScroll(page);
  expect(sql(`select attendee_count from public.rsvp_responses where invitation_id = '${id}';`)).toBe('2');
  await ctx.close();
});

test('mobile: one-tap check-in and media library layout', async ({ page }) => {
  const id = sql(`select id from public.invitations where slug = 'e2e-rsvp-mobile';`) || seed();
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  await page.goto(`admin/guests/${id}/check-in`);
  await page.getByPlaceholder('Name, guest code or table').fill('E2EMOB');
  await expect(page.getByTestId('checkin-row')).toHaveCount(1);
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: 'Check in Mobile Guest' }).click();
  await expect(page.getByRole('button', { name: 'Undo check-in for Mobile Guest' })).toBeVisible();
  expect(sql(`select checked_in_at is not null from public.guests where code = 'E2EMOB22';`)).toBe('t');

  await page.goto('admin/media');
  await expect(page.getByRole('heading', { name: 'Media library' })).toBeVisible();
  await noHorizontalScroll(page);
  await page.goto(`admin/guests/${id}`);
  await expect(page.getByTestId('guest-row')).toHaveCount(1);
});
