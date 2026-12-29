import { expect, test, type Page } from '@playwright/test';

/** Read-only smoke test of the deployed site (no sign-in, no writes). */
const SLUG = process.env.LIVE_SLUG ?? 'amara-turns-one';

function watchCsp(page: Page): string[] {
  const v: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to (load|execute|connect|frame|apply)/i.test(m.text()))
      v.push(m.text());
  });
  return v;
}

test('admin area requires sign-in and the page ships a CSP', async ({ page }) => {
  const csp = watchCsp(page);
  await page.goto('admin');
  await expect(page).toHaveURL(/admin\/login/);
  await expect(page.getByLabel('Email')).toBeVisible();
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain(
    "script-src 'self'",
  );
  expect(csp).toEqual([]);
});

test('pre-rendered link-preview page has Open Graph tags and boots the invitation', async ({
  page,
  request,
}) => {
  const res = await request.get(`invite/${SLUG}/`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain(
    `property="og:url" content="https://myspecialdayinvitation.github.io/invitation-platform/invite/${SLUG}/"`,
  );
  expect(html).toMatch(/property="og:image" content="https:\/\/[^"]+"/);
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
  const csp = watchCsp(page);
  await page.goto(`invite/${SLUG}`);
  const open = page.getByTestId('open-invitation');
  if (await open.isVisible({ timeout: 10_000 }).catch(() => false)) await open.click();
  await expect(page.getByTestId('invitation')).toBeVisible({ timeout: 20_000 });
  // the SPA loaded the invitation from Supabase (works even for an invitation with no sections yet)
  await expect(page).not.toHaveTitle('My Special Day', { timeout: 15_000 });
  expect(await page.title()).toBe(
    html
      .match(/<title>([^<]*)<\/title>/)![1]!
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&'),
  );
  expect(csp).toEqual([]);
});

test('unknown invitation shows a friendly message; privacy notice is public', async ({ page }) => {
  await page.goto('invite/this-does-not-exist-xyz');
  await expect(page.getByRole('heading', { name: 'This invitation isn’t available' })).toBeVisible({
    timeout: 20_000,
  });
  await page.goto('privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy notice for guests' })).toBeVisible();
});

test('default link-preview images and SPA redirect assets are deployed', async ({ request }) => {
  for (const p of ['og/default.jpg', 'og/crown.jpg', 'spa-404.js', 'spa-restore.js', 'link-previews.json']) {
    const r = await request.get(p);
    expect(r.status(), p).toBe(200);
  }
});
