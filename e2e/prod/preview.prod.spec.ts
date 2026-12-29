import { expect, test, type Page } from '@playwright/test';
import { ADMIN } from '../support/global-setup';
import { loginAsAdmin } from '../support/auth';
import { guestContext, invitationIdBySlug, seedInvitation } from '../support/invitations';
import { sql } from '../support/localSupabase';

/**
 * Every preview path, exercised against the PRODUCTION build (`vite build` +
 * `vite preview`) with the Content-Security-Policy meta tag active - the
 * same bundle GitHub Pages serves. Catches blank previews, CSP-blocked
 * frames/blobs and lazy-route hydration problems that the dev server hides.
 */

/** Collects CSP violations and uncaught errors for the whole test. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    const t = m.text();
    if (/Content Security Policy|Refused to (load|frame|connect|execute)/i.test(t))
      problems.push(`csp: ${t}`);
    if (/HydrateFallback/.test(t)) problems.push(`router: ${t}`);
  });
  return problems;
}

async function expectRendered(scope: Page | ReturnType<Page['locator']>) {
  const inv = scope.locator('[data-testid="invitation"]').first();
  await expect(inv).toBeVisible();
  // card & envelope: a sealed envelope first - open it
  const seal = inv.getByTestId('open-invitation');
  if (await seal.isVisible().catch(() => false)) {
    await seal.click();
    await expect(inv.getByTestId('card-front')).toBeVisible();
  }
  // never blank: either real sections or the fallback card
  await expect
    .poll(async () => inv.locator('[data-section]').count(), { timeout: 10_000 })
    .toBeGreaterThan(0);
  const box = await inv.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(200);
}

const createdIds: string[] = [];

test.describe('production build: previews', () => {
  test.afterEach(() => {
    const ids = createdIds.splice(0).map((i) => `'${i}'`);
    sql(
      `delete from public.invitations where slug like 'e2e-prod-%'${ids.length ? ` or id in (${ids.join(',')})` : ''};`,
    );
  });

  test('CSP meta is active and the template preview renders', async ({ page }) => {
    const problems = watch(page);
    await page.goto('preview/template/little-princess');
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("script-src 'self'");
    await expectRendered(page); // opens the sealed envelope
    await expect(page.getByTestId('stationery-stage')).toHaveAttribute('data-state', 'open');
    await expect(page.getByTestId('card-front')).toBeVisible();
    await expect(page.locator('[data-section="welcome"]').first()).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('blank design: seeded sections, live preview, devices, replay, full and admin preview', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    const problems = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);

    // Step 1: occasion + Blank design
    await page.goto('admin/invitations/new');
    await page
      .getByRole('radio', { name: /1st birthday/i })
      .first()
      .click();
    await page.getByRole('button', { name: /blank design/i }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL(/\/edit\?step=event/);
    const id = page.url().match(/invitations\/([0-9a-f-]{36})\/edit/)![1]!;
    createdIds.push(id);

    // Blank design seeds the essentials - never zero sections
    const types = sql(
      `select string_agg(type, ',' order by sort_order) from public.invitation_sections where invitation_id = '${id}';`,
    ).split(',');
    for (const t of ['hero', 'welcome', 'event_details', 'countdown', 'venue', 'rsvp', 'footer'])
      expect(types).toContain(t);

    // Steps 3 + 4: the live preview pane
    for (const step of ['design', 'content']) {
      await page.goto(`admin/invitations/${id}/edit?step=${step}`);
      const pane = page.getByRole('complementary', { name: 'Live preview' });
      await expectRendered(pane.getByTestId('preview-frame').locator('..'));
    }

    // "Full preview" jumps to step 6
    await page.getByRole('button', { name: 'Full preview' }).click();
    await expect(page).toHaveURL(/step=publish/);
    const frame = page.getByTestId('preview-frame');
    for (const device of ['Tablet', 'Desktop', 'Mobile']) {
      await page.getByRole('radio', { name: device }).click();
      await expect(frame).toHaveAttribute('data-device', device.toLowerCase());
      await expectRendered(frame.locator('..'));
    }

    // Replay opening shows the opening screen again
    await page.getByRole('button', { name: /replay opening/i }).click();
    await expect(frame.getByTestId('open-invitation')).toBeVisible();
    await frame.getByTestId('open-invitation').click();
    await expect(frame.getByTestId('stationery-stage')).toHaveAttribute('data-state', 'open');
    await expect(frame.getByTestId('card-front')).toBeVisible();

    // "Open admin preview" (new tab) renders the draft with the preview banner
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: /open admin preview/i }).click(),
    ]);
    const tabProblems = watch(tab);
    await expect(tab.getByRole('status').filter({ hasText: /admin preview/i })).toBeVisible();
    await expectRendered(tab);
    await tab.close();

    // Invitations list: row "Preview" action
    await page.goto('admin/invitations');
    const slug = sql(`select slug from public.invitations where id = '${id}';`);
    await page
      .getByRole('button', { name: new RegExp(`more actions for 1st birthday`, 'i') })
      .first()
      .click();
    const [rowTab] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('menuitem', { name: 'Preview' }).click(),
    ]);
    await expect(rowTab).toHaveURL(new RegExp(`/invite/${slug}`));
    await expectRendered(rowTab);
    await rowTab.close();

    expect([...problems, ...tabProblems]).toEqual([]);
  });

  test('empty invitation: fallback card (guest + admin), publish blocked with a reason', async ({
    page,
    browser,
  }) => {
    const problems = watch(page);
    // a LIVE invitation without sections (like one created before the fix)
    seedInvitation({
      slug: 'e2e-prod-empty-live',
      title: 'E2E Empty Live',
      status: 'published',
      celebrant: 'Amara',
      sections: [],
    });
    const guestCtx = await guestContext(browser);
    const guest = await guestCtx.newPage();
    const guestProblems = watch(guest);
    await guest.goto('invite/e2e-prod-empty-live');
    await guest.getByTestId('open-invitation').click();
    const card = guest.getByTestId('invitation-fallback');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Amara');
    await expect(card).toContainText('E2E Empty Live');
    await expect(card).toContainText('Garden Pavilion');
    await expect(guest.getByTestId('fallback-hint')).toHaveCount(0); // admin hint never shown to guests
    await guestCtx.close();

    // A draft without sections cannot be published
    const draftId = seedInvitation({
      slug: 'e2e-prod-empty-draft',
      title: 'E2E Empty Draft',
      sections: [],
    });
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/invitations/${draftId}/edit?step=publish`);
    const frame = page.getByTestId('preview-frame');
    await frame.getByTestId('open-invitation').click(); // step 6 plays the opening
    await expect(frame.getByTestId('invitation-fallback')).toBeVisible();
    await expect(frame.getByTestId('fallback-hint')).toContainText('Add sections in step 4');
    await expect(page.getByText(/Add at least one visible section/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish invitation' })).toBeDisabled();

    // The database refuses it too (deferred guard, checked at commit)
    expect(() => sql(`update public.invitations set status = 'published' where id = '${draftId}';`)).toThrow(
      /visible section/,
    );
    expect(invitationIdBySlug('e2e-prod-empty-draft')).toBe(draftId);

    // Content step offers the essentials in one click
    await page.goto(`admin/invitations/${draftId}/edit?step=content`);
    await page.getByRole('button', { name: 'Add the essential sections' }).click();
    await expect
      .poll(
        () => sql(`select count(*) from public.invitation_sections where invitation_id = '${draftId}';`),
        {
          timeout: 15_000,
        },
      )
      .toMatch(/^([7-9]|\d\d)$/);
    expect([...problems, ...guestProblems]).toEqual([]);
  });

  test('public page as a guest renders the published invitation', async ({ browser }) => {
    seedInvitation({ slug: 'e2e-prod-public', title: 'E2E Prod Public', status: 'published' });
    const ctx = await guestContext(browser);
    const page = await ctx.newPage();
    const problems = watch(page);
    await page.goto('invite/e2e-prod-public');
    await expectRendered(page);
    await expect(page.getByTestId('card-front')).toContainText('Ava');
    expect(problems).toEqual([]);
    await ctx.close();
  });
});
