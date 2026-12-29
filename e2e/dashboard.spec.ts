import { expect, test, type Page } from '@playwright/test';
import { HOME_HEADING, loginAsAdmin, openAccountPage } from './support/auth';
import { ADMIN } from './support/global-setup';
import { sql } from './support/localSupabase';
import { cleanupE2eData, seedInvitation } from './support/invitations';

/** Same definitions as dashboard_stats(): live invitations only, test RSVPs excluded. */
function expectedTiles() {
  const [upcoming, guests, replies] = sql(`
    with live as (select * from public.invitations where deleted_at is null)
    select
      (select count(*) from live i join public.event_details d on d.invitation_id = i.id
        where i.status <> 'archived' and d.start_at >= now()) || '|' ||
      (select count(*) from public.guests g join live i on i.id = g.invitation_id) || '|' ||
      (select count(*) from public.rsvp_responses r join live i on i.id = r.invitation_id
        where r.deleted_at is null and not r.is_test);`).split('|');
  return { upcoming, guests, replies };
}

async function tileValue(page: Page, id: string) {
  return (await page.getByTestId(`${id}-value`).textContent())?.replace(/[^\d]/g, '');
}

test.describe('home', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('summary tiles show real numbers from dashboard_stats()', async ({ page }) => {
    seedInvitation({ slug: 'e2e-home-tiles', title: 'E2E Home tiles', status: 'published' });
    const want = expectedTiles();
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await expect(page.getByTestId('stat-upcoming')).toBeVisible();
    expect(await tileValue(page, 'stat-upcoming')).toBe(want.upcoming);
    expect(await tileValue(page, 'stat-guests')).toBe(want.guests);
    expect(await tileValue(page, 'stat-replies')).toBe(want.replies);
  });

  test('event card, next steps and recent replies come from real data', async ({ page }) => {
    const id = seedInvitation({
      slug: 'e2e-home-event',
      title: 'E2E Home event',
      status: 'published',
      startAt: new Date(Date.now() + 5 * 60_000).toISOString(), // soonest upcoming event
    });
    sql(`
      insert into public.guests (invitation_id, name, code) values
        ('${id}', 'E2E Guest Yes', 'E2EHOME1'), ('${id}', 'E2E Guest Waiting', 'E2EHOME2');
      insert into public.rsvp_responses (invitation_id, guest_id, respondent_name, attendance, attendee_count)
        select '${id}', id, 'E2E Guest Yes', 'accept', 1 from public.guests where code = 'E2EHOME1';
      insert into public.rsvp_responses (invitation_id, respondent_name, attendance, attendee_count, is_test)
        values ('${id}', 'E2E Test Only', 'accept', 1, true);`);
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.evaluate(() => localStorage.removeItem('msd.share-activity.v1'));
    await page.reload();

    const card = page.locator('[data-testid="home-event-card"][data-slug="e2e-home-event"]');
    await expect(card).toBeVisible();
    await expect(card.getByTestId('card-thumb')).toBeVisible();
    await expect(card.getByTestId('event-replies')).toHaveText('1 yes · 0 no · 1 waiting');
    await expect(card.getByText('Live', { exact: true })).toBeVisible();
    await expect(card.getByRole('link', { name: 'Edit E2E Home event' })).toHaveAttribute(
      'href',
      new RegExp(`/admin/invitations/${id}/edit$`),
    );

    // next steps: guest list done, sharing still to do
    await expect(page.getByTestId('next-step-guests')).toHaveAttribute('data-done', 'true');
    await expect(page.getByTestId('next-step-share')).toHaveAttribute('data-done', 'false');

    // recent replies: real reply listed, test RSVP excluded
    const replies = page.getByTestId('recent-replies');
    await expect(replies).toContainText('E2E Guest Yes');
    await expect(replies).not.toContainText('E2E Test Only');

    // sharing from the checklist opens the share panel; copying the link ticks the step
    await page.getByTestId('next-step-share').getByRole('button').click();
    const dialog = page.getByRole('dialog', { name: 'Share invitation' });
    await expect(dialog.getByTestId('share-url')).toHaveValue(/\/invite\/e2e-home-event$/);
    await dialog.getByTestId('share-copy-link').click();
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    await expect(page.getByTestId('next-step-share')).toHaveAttribute('data-done', 'true');

    // the Share button on the card opens the same dialog
    await card.getByRole('button', { name: 'Share E2E Home event' }).click();
    await expect(page.getByRole('dialog', { name: 'Share invitation' })).toBeVisible();
  });

  test('first-time admin sees a friendly empty state', async ({ page }) => {
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.route('**/rest/v1/rpc/dashboard_stats', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as Record<string, unknown>;
      await route.fulfill({ response: res, json: { ...body, invitations_total: 0 } });
    });
    await page.reload();
    const empty = page.getByTestId('home-empty');
    await expect(empty.getByRole('heading', { name: 'Create your first invitation' })).toBeVisible();
    await empty.getByRole('link', { name: 'Create your first invitation' }).click();
    await expect(page).toHaveURL(/\/admin\/invitations\/new$/);
  });

  test('shows an error state with retry when statistics fail to load', async ({ page }) => {
    seedInvitation({ slug: 'e2e-home-retry', title: 'E2E Retry', status: 'published' });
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
    await expect(page.getByTestId('stat-upcoming')).toBeVisible();
  });
});

test.describe('navigation', () => {
  test('top tabs, Designs hub and the Create button reach every area', async ({ page }) => {
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    const nav = page.getByRole('navigation', { name: 'Admin' });
    await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

    await nav.getByRole('link', { name: 'My events' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'My events' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'My events' })).toHaveAttribute('aria-current', 'page');
    const status = page.getByRole('navigation', { name: 'Invitation status' });
    await status.getByRole('link', { name: 'Upcoming' }).click();
    await expect(page).toHaveURL(/\/admin\/upcoming$/);
    await status.getByRole('link', { name: 'Archived' }).click();
    await expect(page).toHaveURL(/\/admin\/invitations\/archived$/);

    await nav.getByRole('link', { name: 'Guests' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Guests' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Guests' }).getByRole('link', { name: 'Wishes' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Wishes' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Guests' })).toHaveAttribute('aria-current', 'page');

    await nav.getByRole('link', { name: 'Designs' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Designs' })).toBeVisible();
    const designs = page.getByRole('navigation', { name: 'Designs' });
    for (const [tab, heading] of [
      ['Templates', 'Templates'],
      ['Design library', 'Design library'],
      ['Reusable sections', 'Reusable sections'],
      ['Media library', 'Media library'],
    ] as const) {
      await designs.getByRole('link', { name: tab }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Designs' })).toHaveAttribute('aria-current', 'page');
    }

    await page.getByRole('link', { name: 'Create invitation' }).click();
    await expect(page).toHaveURL(/\/admin\/invitations\/new$/);

    await nav.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  });

  test('avatar menu opens every account page and is keyboard friendly', async ({ page }) => {
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    const button = page.getByRole('button', { name: 'Account menu' });
    await button.click();
    const menu = page.getByRole('menu', { name: 'Account' });
    await expect(menu.getByRole('menuitem')).toHaveText([
      'Account settings',
      'Privacy & data',
      'Backup',
      'Activity log',
      'Event categories',
      'Trash',
      'Sign out',
    ]);
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Privacy & data' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    // integrations that need credentials say so instead of pretending to work
    await openAccountPage(page, 'Account settings');
    await expect(page.getByTestId('email-status')).toContainText(/not configured/i);
    await openAccountPage(page, 'Privacy & data');
    await expect(page).toHaveURL(/\/admin\/settings#privacy$/);
    await expect(page.locator('#privacy')).toBeInViewport();
    for (const [item, heading] of [
      ['Backup', 'Backup & recovery'],
      ['Activity log', 'Activity log'],
      ['Event categories', 'Event categories'],
      ['Trash', 'Trash'],
    ] as const) {
      await openAccountPage(page, item);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
    await page.getByTestId('notification-bell').first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
  });
});
