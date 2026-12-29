import { expect, type Page } from '@playwright/test';

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto('admin/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function loginAsAdmin(page: Page, email: string, password: string): Promise<void> {
  await login(page, email, password);
  await expect(page.getByRole('heading', { level: 1, name: /welcome back/i })).toBeVisible();
}
