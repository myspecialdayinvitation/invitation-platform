import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, seedInvitation } from './support/invitations';

test.describe('design controls & right preview pane', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('persistent right preview updates live for 1st-birthday elements, alignment and font size', async ({
    page,
  }) => {
    const id = seedInvitation({
      slug: 'e2e-design-controls',
      title: "Sofia's 1st Birthday",
      status: 'draft',
      sections: ['cover', 'hero', 'welcome', 'event_details', 'footer'],
    });
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/invitations/${id}/edit?step=design`);

    const previewAside = page.getByRole('complementary', { name: 'Live preview' });
    await expect(previewAside).toBeVisible();
    await expect(previewAside.getByRole('radiogroup', { name: 'Preview device' })).toBeVisible();
    await expect(previewAside.getByRole('button', { name: 'Replay opening' })).toBeVisible();

    const frame = previewAside.getByTestId('preview-frame');
    await expect(frame).toHaveAttribute('data-device', 'mobile');
    await previewAside.getByRole('radio', { name: 'Desktop' }).click();
    await expect(frame).toHaveAttribute('data-device', 'desktop');
    await previewAside.getByRole('radio', { name: 'Mobile' }).click();
    await expect(frame).toHaveAttribute('data-device', 'mobile');

    // 1st-birthday milestone topper & decorations (Little Princess ships with one-crown + bunting + floral-garland)
    const card = previewAside.getByTestId('card-front');
    await expect(card).toHaveAttribute('data-badge', 'one-crown');
    await expect(card.locator('[data-badge="one-crown"]')).toBeVisible();
    await expect(card.locator('.sc-accent--bunting')).toBeVisible();
    await expect(card.locator('.sc-accent--floral')).toHaveCount(0);
    await expect(card.locator('.sc-accent--garland')).toBeVisible();

    // Switch topper to Teddy "1", then back to Crown "1" and add Pastel balloons (3/3)
    await page.getByRole('radio', { name: 'Teddy "1"' }).click();
    await expect(card).toHaveAttribute('data-badge', 'teddy-one');
    await page.getByRole('radio', { name: 'Crown "1"' }).click();
    await page.getByRole('button', { name: 'Pastel balloons' }).click();
    await expect(card).toHaveAttribute('data-badge', 'one-crown');
    await expect(card.locator('.sc-accent--bunting')).toBeVisible();
    await expect(card.locator('.sc-accent--balloons')).toBeVisible();

    // Save showcase screenshot of the 1st-birthday elements + Meta-style right preview
    await page.getByRole('heading', { name: '1st birthday & celebration elements' }).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bf94030f-89b6-4c53-b1a9-ce8354d6e2e0/redesign_shots/wizard-birthday-elements.png',
    });

    // Text alignment (always visible under font pairing presets)
    const typo = page.getByTestId('typography-controls');
    await typo.getByRole('radio', { name: 'Left' }).click();
    await expect(card).toHaveAttribute('data-align', 'left');
    await typo.getByRole('radio', { name: 'Right' }).click();
    await expect(card).toHaveAttribute('data-align', 'right');
    await typo.getByRole('radio', { name: 'Center' }).click();
    await expect(card).toHaveAttribute('data-align', 'center');

    // Heading & body size presets immediately update CSS vars on the live preview
    await typo.getByRole('group', { name: 'Heading size presets' }).getByRole('button', { name: 'L' }).click();
    await typo.getByRole('group', { name: 'Body text size presets' }).getByRole('button', { name: 'L' }).click();
    const root = previewAside.getByTestId('invitation');
    const scales = await root.evaluate((el) => ({
      heading: (el as HTMLElement).style.getPropertyValue('--inv-card-h-scale'),
      body: (el as HTMLElement).style.getPropertyValue('--inv-body-scale'),
    }));
    expect(scales.heading).toBe('1.2');
    expect(scales.body).toBe(String(18 / 16));

    // Save showcase screenshot of typography controls (alignment + resize) + live right preview
    await typo.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bf94030f-89b6-4c53-b1a9-ce8354d6e2e0/redesign_shots/wizard-typography-preview.png',
    });

    // Replay opening shows sealed envelope inside the right preview
    await previewAside.getByRole('button', { name: 'Replay opening' }).click();
    await expect(previewAside.getByTestId('open-invitation')).toBeVisible();
  });
});
