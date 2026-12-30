import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SHOT_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bf94030f-89b6-4c53-b1a9-ce8354d6e2e0/redesign_shots';

test('public storefront shows 14 live templates, filters, opens samples with footer credit, links to admin, and passes WCAG AA', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('.');

  await expect(page.getByTestId('storefront-hero')).toBeVisible();
  await expect(page.getByTestId('storefront-gallery')).toBeVisible();
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(14);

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

  // Category filter narrows the gallery cleanly.
  await page.getByTestId('storefront-filter-birthdays').click();
  await expect(page.getByTestId('storefront-template-card')).toHaveCount(5);

  // Quiet Admin link reaches the login page.
  await page.getByTestId('storefront-admin-link').click();
  await expect(page).toHaveURL(/admin\/login/);

  // Opening a live sample renders the interactive invitation + footer credit pill.
  await page.goto('preview/template/little-princess');
  await page.getByTestId('open-invitation').click();
  await expect(page.getByTestId('footer-brand-credit')).toBeVisible();
  await expect(page.getByTestId('footer-brand-credit')).toContainText('Made with My Special Day');
});
