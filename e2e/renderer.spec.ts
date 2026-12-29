import { expect, test } from '@playwright/test';

/**
 * Public invitation renderer, exercised through the template sample pages
 * (/preview/template/:slug). No database writes.
 */
const SLUGS = [
  'minimalist-elegance',
  'pastel-dream',
  'floral-romance',
  'modern-luxury',
  'classic-wedding',
  'garden-celebration',
  'little-princess',
  'little-gentleman',
  'whimsical-birthday',
  'black-and-gold',
  'rustic-celebration',
  'modern-corporate',
  'tropical-celebration',
  'filipino-traditional-celebration',
];

test.describe('invitation renderer (template samples)', () => {
  test('Little Princess: card & envelope, sections, calendar, directions and lightbox', async ({ page }) => {
    await page.goto('preview/template/little-princess');
    await expect(page.getByTestId('invitation')).toHaveAttribute('data-mode', 'public');

    const open = page.getByTestId('open-invitation');
    await expect(open).toBeVisible();
    // sealed envelope -> card slides out on top of the event page
    await expect(page.getByTestId('stationery-stage')).toHaveAttribute('data-state', 'sealed');
    await open.click();
    await expect(open).toBeHidden();
    await expect(page.getByTestId('stationery-stage')).toHaveAttribute('data-state', 'open');
    const card = page.getByTestId('card-front');
    await expect(card.getByRole('heading', { level: 1 })).toHaveText('Sofia');
    await expect(card).toContainText('February');

    const types = await page
      .locator('[data-section]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-section')));
    expect(types).not.toContain('hero'); // the card front replaces the hero banner
    expect(types[0]).toBe('welcome');
    expect(types).toContain('countdown');
    expect(types).toContain('rsvp'); // the real RSVP form (M6) renders on public pages
    expect(types).not.toContain('wishes'); // unbuilt placeholder sections stay hidden

    await expect(page.getByTestId('countdown')).toHaveAttribute('data-phase', 'upcoming');
    const bar = page.getByTestId('sticky-bar');
    await expect(bar.getByRole('button', { name: 'RSVP' })).toBeVisible();
    await bar.getByRole('button', { name: /Add to calendar/ }).click();
    await expect(page.getByRole('link', { name: /Google Calendar/ })).toHaveAttribute(
      'href',
      /calendar\.google\.com/,
    );
    await expect(page.getByRole('link', { name: /Google Maps/ })).toHaveAttribute(
      'href',
      /google\.com\/maps\/dir/,
    );
    await expect(page.getByRole('link', { name: /Apple Maps/ })).toHaveAttribute('href', /maps\.apple\.com/);
    await expect(page.getByRole('link', { name: /Waze/ })).toHaveAttribute('href', /waze\.com\/ul/);
    await expect(page.getByRole('button', { name: /Background music|music/i })).toHaveAttribute(
      'aria-pressed',
      /true|false/,
    );

    await page
      .getByRole('button', { name: /Open photo:/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog', { name: 'Photo viewer' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('1 / 6');
    await page.keyboard.press('ArrowRight');
    await expect(dialog).toContainText('2 / 6');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('every template renders without errors or horizontal overflow at 360px', async ({ page }) => {
    test.setTimeout(120_000); // 14 templates, each with its opening animation
    await page.setViewportSize({ width: 360, height: 780 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    for (const slug of SLUGS) {
      await page.goto(`preview/template/${slug}`);
      await expect(page.getByTestId('invitation')).toBeVisible();
      const open = page.getByTestId('open-invitation');
      if (await open.count()) {
        await open.click();
        await expect(open).toBeHidden();
      }
      await expect(page.getByTestId('card-front').locator('h1')).not.toBeEmpty();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${slug} overflows horizontally`).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });

  test('unknown template shows a friendly not-found page', async ({ page }) => {
    await page.goto('preview/template/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Template not found' })).toBeVisible();
  });
});
