import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { sql } from './support/localSupabase';

function row(page: Page, slug: string) {
  return page.locator(`[data-testid="category-row"][data-slug="${slug}"]`);
}

test.describe('event categories CRUD', () => {
  test.beforeEach(async ({ page }) => {
    sql(`delete from public.event_categories where slug like 'e2e-%';`);
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page
      .getByRole('navigation', { name: 'Admin' })
      .getByRole('link', { name: /Event categories/ })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Event categories' })).toBeVisible();
    await expect(page.getByTestId('category-row').first()).toBeVisible();
  });

  test('create, edit and delete a custom category', async ({ page }) => {
    // Create (with validation first)
    await page.getByRole('button', { name: 'New category' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New category' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Create category' }).click();
    await expect(dialog.getByText('Name must be at least 2 characters', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Choose a group', { exact: true })).toBeVisible();

    await dialog.getByLabel('Name').fill('E2E Garden Party');
    await expect(dialog.getByLabel('Slug')).toHaveValue('e2e-garden-party'); // auto-slug
    await dialog.getByLabel('Group').selectOption('other');
    await dialog.getByLabel('Description').fill('Outdoor celebrations');
    await dialog.getByRole('button', { name: 'Remove Countdown' }).click();
    await dialog.getByRole('button', { name: 'Photo gallery' }).click();
    await dialog.getByRole('button', { name: 'Create category' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Created “E2E Garden Party”')).toBeVisible();

    const created = row(page, 'e2e-garden-party');
    await expect(created).toContainText('Custom');
    await expect(created).toContainText('Outdoor celebrations');
    const sections = sql(
      `select array_to_string(recommended_sections, ',') from public.event_categories where slug = 'e2e-garden-party';`,
    );
    expect(sections.split(',')).toContain('gallery');
    expect(sections.split(',')).not.toContain('countdown');

    // Duplicate slug is rejected with a friendly message
    await page.getByRole('button', { name: 'New category' }).first().click();
    const dup = page.getByRole('dialog', { name: 'New category' });
    await dup.getByLabel('Name').fill('E2E Garden Party Two');
    await dup.getByLabel('Slug').fill('e2e-garden-party');
    await dup.getByLabel('Group').selectOption('other');
    await dup.getByRole('button', { name: 'Create category' }).click();
    await expect(dup.getByRole('alert')).toContainText('slug is already taken');
    page.once('dialog', (d) => void d.accept()); // "discard unsaved changes?" confirm
    await dup.getByRole('button', { name: 'Cancel' }).click();
    await expect(dup).toBeHidden();

    // Edit
    await created.getByRole('button', { name: 'Edit E2E Garden Party' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit category' });
    await edit.getByLabel('Name').fill('E2E Garden Soirée');
    await edit.getByLabel('Description').fill('Evening garden celebrations');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await expect(row(page, 'e2e-garden-party')).toContainText('E2E Garden Soirée');
    await expect(row(page, 'e2e-garden-party')).toContainText('Evening garden celebrations');

    // Search
    await page.getByPlaceholder('Search by name, slug or description').fill('soirée');
    await expect(page.getByTestId('category-row')).toHaveCount(1);
    await page.getByPlaceholder('Search by name, slug or description').fill('zzz-nothing');
    await expect(page.getByText('No matching categories')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();

    // Delete
    await row(page, 'e2e-garden-party').getByRole('button', { name: 'Delete E2E Garden Soirée' }).click();
    const confirm = page.getByRole('dialog', { name: 'Delete category?' });
    await confirm.getByRole('button', { name: 'Delete category' }).click();
    await expect(page.getByText('Deleted “E2E Garden Soirée”')).toBeVisible();
    await expect(row(page, 'e2e-garden-party')).toHaveCount(0);
    expect(sql(`select count(*) from public.event_categories where slug = 'e2e-garden-party';`)).toBe('0');

    // Recorded in the activity log
    await page
      .getByRole('navigation', { name: 'Admin' })
      .getByRole('link', { name: /Activity log/ })
      .click();
    await expect(page.getByText('Category "E2E Garden Soirée" deleted').first()).toBeVisible();
  });

  test('built-in categories are protected', async ({ page }) => {
    const sys = sql(
      `select slug || '|' || name from public.event_categories where is_system order by sort_order limit 1;`,
    );
    const [slug, name] = sys.split('|') as [string, string];
    const original = sql(
      `select coalesce(description, '') from public.event_categories where slug = '${slug}';`,
    );
    const r = row(page, slug);
    await expect(r).toContainText('Built-in');
    await expect(r.getByRole('button', { name: /Cannot delete/ })).toBeDisabled();

    await r.getByRole('button', { name: `Edit ${name}` }).click();
    const edit = page.getByRole('dialog', { name: 'Edit category' });
    await expect(edit.getByLabel('Name')).toHaveAttribute('readonly', '');
    await expect(edit.getByLabel('Slug')).toHaveAttribute('readonly', '');
    await edit.getByLabel('Description').fill('Edited by e2e');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await expect(r).toContainText('Edited by e2e');
    // restore the seed value
    sql(
      `update public.event_categories set description = nullif($q$${original}$q$, '') where slug = '${slug}';`,
    );
  });
});
