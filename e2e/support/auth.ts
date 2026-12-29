import { expect, type Page } from '@playwright/test';

/** Home greets the admin by time of day ("Good evening, Anna"). */
export const HOME_HEADING = /^Good (morning|afternoon|evening)\b/;

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto('admin/login');
  // The login route is lazy-loaded; re-fill if a re-render cleared the field (seen as a rare flake).
  const emailBox = page.getByLabel('Email');
  await expect(async () => {
    await emailBox.fill(email);
    await expect(emailBox).toHaveValue(email, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await page.getByLabel('Password', { exact: true }).fill(password);
  await expect(emailBox).toHaveValue(email);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function loginAsAdmin(page: Page, email: string, password: string): Promise<void> {
  await login(page, email, password);
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
}

/**
 * Opens an account-level page. Desktop: avatar menu in the top bar.
 * Mobile: the "More" sheet from the bottom tab bar.
 */
export async function openAccountPage(page: Page, name: string | RegExp): Promise<void> {
  const avatar = page.getByRole('button', { name: 'Account menu' });
  if (await avatar.isVisible()) {
    await avatar.click();
    await page.getByRole('menu', { name: 'Account' }).getByRole('menuitem', { name }).click();
  } else {
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'More' }).click();
    await page.getByRole('dialog', { name: 'More' }).getByRole('link', { name }).click();
  }
}

/** Signs out through the account menu (desktop) or the More sheet (mobile). */
export async function signOut(page: Page): Promise<void> {
  const avatar = page.getByRole('button', { name: 'Account menu' });
  if (await avatar.isVisible()) {
    await avatar.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
  } else {
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'More' }).click();
    await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: 'Sign out' }).click();
  }
}
