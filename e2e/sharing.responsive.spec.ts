import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';

/** Mobile (Pixel 7) layout checks for the M7 sharing UI and wishes wall. */
test.describe.configure({ mode: 'serial' });
test.beforeEach(() => cleanupE2eData());
test.afterAll(() => cleanupE2eData());

const noHorizontalOverflow = () =>
  document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;

test('mobile: share dialog and QR fit the screen', async ({ page }) => {
  const id = seedInvitation({ slug: 'e2e-mshare', title: 'E2E Mobile share', status: 'published' });
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  await page.goto(`admin/invitations/${id}/edit?step=publish`);
  const card = page.getByTestId('share-card');
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByTestId('qr-preview')).toBeVisible();
  await card.getByRole('button', { name: 'Share invitation…' }).click();
  const panel = page.getByTestId('share-panel');
  await expect(panel.getByTestId('share-whatsapp')).toBeVisible();
  // phones get the Messenger app deep link
  expect(await panel.getByTestId('share-messenger').getAttribute('data-href')).toMatch(
    /^fb-messenger:\/\/share\?link=/,
  );
  expect(await panel.getByTestId('share-sms').getAttribute('data-href')).toMatch(/^sms:\?body=/);
  expect(await page.evaluate(noHorizontalOverflow)).toBe(true);
});

test('mobile: wishes wall form is usable at phone width', async ({ browser }) => {
  seedInvitation({
    slug: 'e2e-mwish',
    title: 'E2E Mobile wishes',
    status: 'published',
    sections: ['hero', 'wishes'],
  });
  const ctx = await guestContext(browser);
  const page = await ctx.newPage();
  await page.goto('invite/e2e-mwish');
  const open = page.getByTestId('open-invitation');
  await expect(page.getByTestId('invitation')).toBeVisible();
  if (await open.isVisible().catch(() => false)) await open.click();
  const form = page.getByTestId('wish-form');
  await form.scrollIntoViewIfNeeded();
  await expect(form.getByLabel('Your wish')).toBeVisible();
  const box = await form.getByRole('button', { name: 'Send wish' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(40); // comfortable tap target
  expect(await page.evaluate(noHorizontalOverflow)).toBe(true);
  await ctx.close();
});
