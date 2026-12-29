import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { sql } from './support/localSupabase';

test.describe('dashboard', () => {
  test('shows real statistics from dashboard_stats() and recent activity', async ({ page }) => {
    const categories = Number(sql('select count(*) from public.event_categories;'));
    const templates = Number(sql('select count(*) from public.templates where is_active;'));
    const invitations = Number(sql('select count(*) from public.invitations where deleted_at is null;'));

    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await expect(page.getByTestId('stat-Categories & templates')).toHaveText(`${categories} / ${templates}`);
    await expect(page.getByTestId('stat-Invitations')).toHaveText(String(invitations));
    await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  });

  test('every navigation item opens a page; unbuilt pages are honest', async ({ page }) => {
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    const nav = page.getByRole('navigation', { name: 'Admin' });

    await nav.getByRole('link', { name: /Invitations/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Invitations' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'New invitation' }).first()).toBeVisible();

    await nav.getByRole('link', { name: /Media library/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Media library' })).toBeVisible();

    await nav.getByRole('link', { name: /Guests & RSVPs/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Guests & RSVPs' })).toBeVisible();

    // integrations that need credentials say so instead of pretending to work
    await nav.getByRole('link', { name: /Settings/ }).click();
    await expect(page.getByTestId('email-status')).toContainText(/not configured/i);

    await nav.getByRole('link', { name: /Activity log/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Activity log' })).toBeVisible();

    await nav.getByRole('link', { name: /Dashboard/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: /welcome back/i })).toBeVisible();
  });

  test('shows an error state with retry when statistics fail to load', async ({ page }) => {
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    let fail = true;
    await page.route('**/rest/v1/rpc/dashboard_stats', (route) =>
      fail
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'boom' }),
          })
        : route.continue(),
    );
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Could not load statistics' })).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByTestId('stat-Invitations')).toBeVisible();
  });
});
