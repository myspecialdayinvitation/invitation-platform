import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';

test('mobile: navigation drawer opens, navigates and closes', async ({ page }) => {
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  // Desktop sidebar is hidden on phones
  await expect(page.getByRole('navigation', { name: 'Admin' })).toBeHidden();

  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: /Event categories/ }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Event categories' })).toBeVisible();

  // No horizontal scrolling on small screens
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
