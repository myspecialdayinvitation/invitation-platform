import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';

/**
 * Automated accessibility checks (axe-core, WCAG 2.1 A/AA rules) on the
 * pages guests and the admin use most. Fails on serious/critical issues.
 */
test.beforeEach(() => cleanupE2eData());
test.afterAll(() => cleanupE2eData());

async function audit(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = bad.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) e.g. ${v.nodes[0]?.target.join(' ')}`,
  );
  expect(summary, `${label}\n${summary.join('\n')}`).toEqual([]);
}

test('public invitation, wishes and privacy pages have no serious accessibility violations', async ({
  browser,
}) => {
  seedInvitation({
    slug: 'e2e-a11y',
    title: 'E2E Accessible party',
    status: 'published',
    sections: ['hero', 'welcome', 'countdown', 'event_details', 'map', 'rsvp', 'wishes', 'qr_code', 'footer'],
  });
  const ctx = await guestContext(browser);
  const page = await ctx.newPage();
  await page.goto('invite/e2e-a11y');
  const open = page.getByTestId('open-invitation');
  await expect(page.getByTestId('invitation')).toBeVisible();
  if (await open.isVisible().catch(() => false)) await open.click();
  await expect(page.getByTestId('wish-form')).toBeVisible();
  await page.waitForTimeout(800); // reveal animations settle
  await audit(page, 'public invitation');
  await page.goto('privacy');
  await audit(page, 'privacy notice');
  await page.goto('invite/e2e-a11y-missing');
  await expect(page.getByRole('heading', { name: 'This invitation isn’t available' })).toBeVisible();
  await audit(page, 'not found');
  await ctx.close();
});

test('admin login, dashboard, wishes, settings and share dialog have no serious accessibility violations', async ({
  page,
}) => {
  await page.goto('admin/login');
  await audit(page, 'login');
  const id = seedInvitation({ slug: 'e2e-a11y-admin', title: 'E2E A11y admin', status: 'published' });
  await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  await audit(page, 'dashboard');
  await page.goto('admin/wishes');
  await expect(page.getByRole('heading', { level: 1, name: 'Wishes' })).toBeVisible();
  await audit(page, 'wishes');
  await page.goto('admin/settings');
  await expect(page.getByTestId('retention-card')).toBeVisible();
  await audit(page, 'settings');
  await page.goto(`admin/invitations/${id}/edit?step=publish`);
  await page.getByTestId('share-card').getByRole('button', { name: 'Share invitation…' }).click();
  await expect(page.getByTestId('share-panel')).toBeVisible();
  await audit(page, 'share dialog');
});
