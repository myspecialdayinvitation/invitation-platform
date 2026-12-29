import { expect, test, type Page } from '@playwright/test';
import { HOME_HEADING, loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test('mobile: bottom tab bar navigates; desktop top bar is hidden', async ({ page }) => {
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  await expect(page.getByRole('navigation', { name: 'Admin' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeHidden();
  const bar = page.getByRole('navigation', { name: 'Primary' });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

  // every tab is a comfortable touch target
  for (const el of await bar.locator('a, button').all()) {
    const box = await el.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  await bar.getByRole('link', { name: 'Events' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'My events' })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page');
  await noHorizontalScroll(page);

  await bar.getByRole('link', { name: 'Guests' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Guests' })).toBeVisible();

  await bar.getByRole('link', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/admin\/invitations\/new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'New invitation' })).toBeVisible();

  await bar.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await noHorizontalScroll(page);
});

test('mobile: More sheet lists everything else, navigates and closes', async ({ page }) => {
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  const bar = page.getByRole('navigation', { name: 'Primary' });
  await bar.getByRole('button', { name: 'More' }).click();
  const sheet = page.getByRole('dialog', { name: 'More' });
  await expect(sheet).toBeVisible();
  for (const name of [
    'Upcoming events',
    'Wishes',
    'Templates',
    'Design library',
    'Reusable sections',
    'Media library',
    'Account settings',
    'Privacy & data',
    'Notifications',
    'Backup',
    'Activity log',
    'Event categories',
    'Trash',
  ]) {
    await expect(sheet.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expect(sheet.getByRole('button', { name: 'Sign out' })).toBeVisible();

  // Esc closes it
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await bar.getByRole('button', { name: 'More' }).click();
  await sheet.getByRole('link', { name: 'Event categories' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Event categories' })).toBeVisible();
  await noHorizontalScroll(page);
});
