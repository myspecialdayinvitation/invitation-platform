import { expect, type Page } from '@playwright/test';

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
  await expect(page.getByRole('heading', { level: 1, name: /welcome back/i })).toBeVisible();
}
