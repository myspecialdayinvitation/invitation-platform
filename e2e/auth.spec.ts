import { expect, test } from '@playwright/test';
import { login, loginAsAdmin } from './support/auth';
import { ADMIN, VIEWER } from './support/global-setup';
import { clearMailbox, inviteUser, recreateUser, waitForAuthLink } from './support/localSupabase';

const APP = 'http://127.0.0.1:5173/invitation-platform';

test.describe('authentication', () => {
  test('protected pages redirect to login and return after sign-in', async ({ page }) => {
    await page.goto('admin/categories');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    await page.getByLabel('Email').fill(ADMIN.email);
    await page.getByLabel('Password', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin\/categories$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Event categories' })).toBeVisible();
  });

  test('shows validation and wrong-password errors', async ({ page }) => {
    await page.goto('admin/login');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Enter your password')).toBeVisible();

    await login(page, ADMIN.email, 'definitely-wrong-1');
    await expect(page.getByRole('alert').filter({ hasText: 'Incorrect email or password.' })).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test('session persists across reloads and sign-out ends it', async ({ page }) => {
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: /welcome back/i })).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto('admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test('non-admin accounts are denied', async ({ page }) => {
    await login(page, VIEWER.email, VIEWER.password);
    await expect(page.getByRole('heading', { name: 'Admin access required' })).toBeVisible();
    await expect(page.getByText(/welcome back/i)).toHaveCount(0);
  });

  test('forgot password -> email link -> set new password -> signed in', async ({ page }) => {
    const user = { email: 'e2e-reset@local.test', password: 'OldPassword-123' };
    await recreateUser(user.email, user.password, 'admin');
    await clearMailbox(user.email);

    await page.goto('admin/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email').fill(user.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    const link = await waitForAuthLink(user.email);
    expect(link).toContain('type=recovery');
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();

    await page.getByLabel('New password').fill('short');
    await page.getByLabel('Confirm password').fill('short');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByText('Use at least 10 characters', { exact: true })).toBeVisible();

    await page.getByLabel('New password').fill('NewPassword-456');
    await page.getByLabel('Confirm password').fill('NewPassword-456');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /welcome back/i })).toBeVisible();

    // the new password works, the old one does not
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await login(page, user.email, user.password);
    await expect(page.getByText('Incorrect email or password.')).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill('NewPassword-456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /welcome back/i })).toBeVisible();
  });

  test('invite link lets a new user create a password (non-admin stays blocked)', async ({ page }) => {
    const email = 'e2e-invitee@local.test';
    await clearMailbox(email);
    await inviteUser(email, `${APP}/admin/reset-password`);
    const link = await waitForAuthLink(email);
    expect(link).toContain('type=invite');

    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Create your password' })).toBeVisible();
    await page.getByLabel('New password').fill('InvitedUser-789');
    await page.getByLabel('Confirm password').fill('InvitedUser-789');
    await page.getByRole('button', { name: 'Save password' }).click();
    // Only the owner's email is auto-promoted; any other invitee gets no admin access.
    await expect(page.getByRole('heading', { name: 'Admin access required' })).toBeVisible();
  });

  test('expired or invalid links explain what to do', async ({ page }) => {
    await page.goto(
      'admin/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    await expect(page.getByRole('heading', { name: "This link can't be used" })).toBeVisible();
    await expect(page.getByText(/Email link is invalid or has expired/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Send a new link' })).toBeVisible();
  });

  test('deep links survive the GitHub Pages 404 redirect format', async ({ page }) => {
    // public/404.html turns /invitation-platform/admin/login into /invitation-platform/?/admin/login
    await page.goto('?/admin/login');
    await expect(page).toHaveURL(/\/invitation-platform\/admin\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
