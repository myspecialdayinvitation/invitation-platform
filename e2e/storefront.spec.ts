import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SHOT_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bf94030f-89b6-4c53-b1a9-ce8354d6e2e0/redesign_shots';

test('public storefront shows 14 phone-mockup templates + custom card, filters, searches, sorts, opens occasion-styled samples, and passes WCAG AA', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('.');

  await expect(page.getByTestId('storefront-hero')).toBeVisible();
  await expect(page.getByTestId('storefront-gallery')).toBeVisible();
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(14);
  await expect(page.getByTestId('storefront-custom-card')).toHaveCount(1);
  await expect(page.getByTestId('storefront-custom-card')).toContainText('Your Custom Theme');

  // Accessibility check on the storefront homepage.
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = audit.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes[0]?.target.join(' ')}`);
  expect(serious).toEqual([]);

  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOT_DIR}/storefront-home-1280.png`, fullPage: true });

  // Mobile layout check & screenshot.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOT_DIR}/storefront-home-390.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });

  // Sort toggle A-Z puts Black and Gold first.
  await page.getByTestId('storefront-sort-az').click();
  await expect(page.getByTestId('storefront-template-card').first()).toContainText('Black and Gold');

  // Category filter narrows the gallery and adapts the Custom Theme card.
  await page.getByTestId('storefront-filter-birthdays').click();
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(5);
  await expect(page.getByTestId('storefront-custom-card')).toContainText('Custom Birthday Theme');

  await page.getByTestId('storefront-filter-weddings').click();
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(4);
  await expect(page.getByTestId('storefront-custom-card')).toContainText('Custom Wedding Theme');

  // Search filter works across all themes.
  await page.getByTestId('storefront-filter-all').click();
  await page.getByTestId('storefront-search').fill('princess');
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(1);
  await expect(page.getByTestId('storefront-template-card').first()).toContainText('Little Princess');
  await page.getByTestId('storefront-search').fill('');
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(14);

  // Quiet Admin link reaches the login page.
  await page.getByTestId('storefront-admin-link').click();
  await expect(page).toHaveURL(/admin\/login/);

  // Opening a birthday sample renders occasion='birthdays' + full-bleed page + footer credit.
  await page.goto('preview/template/little-princess');
  await page.getByTestId('open-invitation').click();
  await expect(page.getByTestId('invitation')).toHaveAttribute('data-occasion', 'birthdays');
  await expect(page.getByTestId('footer-brand-credit')).toBeVisible();
  await expect(page.getByTestId('footer-brand-credit')).toContainText('Made with My Special Day');
  await expect(page.locator('.sc-page')).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('.sc-page')?.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOT_DIR}/invite-fullbleed-birthday-1280.png` });

  // Opening a wedding sample renders occasion='weddings' + full-bleed editorial page.
  await page.goto('preview/template/floral-romance');
  await page.getByTestId('open-invitation').click();
  await expect(page.getByTestId('invitation')).toHaveAttribute('data-occasion', 'weddings');
  await expect(page.locator('.sc-page')).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('.sc-page')?.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOT_DIR}/invite-fullbleed-wedding-1280.png` });
});
