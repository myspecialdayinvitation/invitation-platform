import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { sql } from './support/localSupabase';
import { cleanupE2eData, expectSaved, guestContext, seedInvitation } from './support/invitations';

/** Mobile (Pixel 7) checks for M3/M4: wizard works on a phone and the public page fits. */
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => cleanupE2eData());
test.afterAll(() => cleanupE2eData());

async function noHorizontalScroll(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test('mobile: create an invitation through the wizard and preview it', async ({ page }) => {
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  await page.goto('admin/invitations/new');
  await page.getByRole('radio', { name: /^Kids Birthday/ }).click();
  await page.getByRole('button', { name: 'Use template Whimsical Birthday' }).click();
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/step=event/);
  await page.getByLabel('Invitation title').fill('E2E Mobile Party');
  await page.getByLabel('Invitation link').fill('e2e-mobile-party');
  await page.getByLabel('Celebrant name').fill('Miko');
  await page.getByLabel('Starts').fill('2027-03-01T14:00');
  await expectSaved(page);
  await noHorizontalScroll(page);

  await page.getByRole('button', { name: 'Preview & publish' }).click();
  await expect(page.getByTestId('preview-frame')).toBeVisible();
  await noHorizontalScroll(page);
  expect(
    sql(
      `select celebrant_name from public.event_details d join public.invitations i on i.id = d.invitation_id where i.slug = 'e2e-mobile-party';`,
    ),
  ).toBe('Miko');
});

test('mobile: public invitation fits the screen and opens', async ({ browser }) => {
  seedInvitation({
    slug: 'e2e-mobile-public',
    title: 'E2E Mobile Public',
    status: 'published',
    sections: ['cover', 'hero', 'countdown', 'event_details', 'venue', 'footer'],
  });
  const ctx = await guestContext(browser);
  const page = await ctx.newPage();
  await page.goto('invite/e2e-mobile-public');
  const open = page.getByTestId('open-invitation');
  await expect(open).toBeVisible();
  await open.click();
  await expect(page.getByTestId('countdown')).toBeVisible();
  await noHorizontalScroll(page);
  await expect(page.getByRole('link', { name: /Waze/ })).toBeVisible();
  await ctx.close();
});
