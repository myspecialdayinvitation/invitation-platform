import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, seedInvitation } from './support/invitations';
import { sql } from './support/localSupabase';

/**
 * M8 backup & recovery against the LOCAL stack: download a backup in the UI,
 * permanently delete an invitation, restore it (skip existing) and check the
 * rows are identical, then restore it again as a new draft copy.
 */
const SLUG = 'e2e-backup';
const CHILD_TABLES = [
  'event_details',
  'theme_settings',
  'rsvp_settings',
  'invitation_sections',
  'program_items',
  'media_usages',
  'guests',
  'rsvp_responses',
  'wishes',
];

type Row = Record<string, unknown>;
interface Backup {
  format: string;
  tables: Record<string, Row[]>;
  [k: string]: unknown;
}

function snapshot(id: string): string {
  return sql(`
    select string_agg(x, E'\\n' order by x) from (
      select 'i' || to_jsonb(i)::text as x from public.invitations i where id = '${id}'
      union all select 'd' || to_jsonb(d)::text from public.event_details d where invitation_id = '${id}'
      union all select 's' || to_jsonb(s)::text from public.invitation_sections s where invitation_id = '${id}'
      union all select 'g' || to_jsonb(g)::text from public.guests g where invitation_id = '${id}'
      union all select 'r' || to_jsonb(r)::text from public.rsvp_responses r where invitation_id = '${id}'
    ) t;`);
}

test.describe('backup & recovery', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('download a backup, wipe an invitation, restore it, then restore it as a copy', async ({ page }) => {
    const id = seedInvitation({ slug: SLUG, title: 'E2E Backup party', status: 'published' });
    sql(`
      insert into public.guests (id, invitation_id, name, code, allowed_seats, table_name)
      values ('e2eb0000-0000-4000-8000-000000000001', '${id}', 'Lola Nena', 'E2EBK001', 2, 'Table 1'),
             ('e2eb0000-0000-4000-8000-000000000002', '${id}', 'Tito Boy', 'E2EBK002', 1, null);
      insert into public.rsvp_responses (invitation_id, guest_id, respondent_name, respondent_email, attendance,
                                         attendee_count, source)
      values ('${id}', 'e2eb0000-0000-4000-8000-000000000001', 'Lola Nena', 'lola.e2e@example.com', 'accept', 2,
              'manual');`);
    const before = snapshot(id);

    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto('admin/backup');
    await expect(page.getByRole('heading', { level: 1, name: 'Backup & recovery' })).toBeVisible();
    await expect(page.getByTestId('free-tier-backups')).toContainText('no automatic backups');

    // ---- download ---------------------------------------------------------
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download backup' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^invitation-backup-\d{8}-\d{4}\.json$/);
    const file = await download.path();
    const backup = JSON.parse(readFileSync(file, 'utf8')) as Backup;
    expect(backup.format).toBe('invitation-platform-backup');
    expect(backup.tables.invitations!.filter((r) => r.id === id)).toHaveLength(1);
    expect(
      backup.tables
        .guests!.filter((r) => r.invitation_id === id)
        .map((r) => r.code)
        .sort(),
    ).toEqual(['E2EBK001', 'E2EBK002']);
    expect(backup.tables.rsvp_responses!.filter((r) => r.invitation_id === id)).toHaveLength(1);
    expect(backup.tables.audit_logs).toBeUndefined(); // off by default

    // ---- wipe -------------------------------------------------------------
    sql(`delete from public.invitations where id = '${id}';`);
    expect(sql(`select count(*) from public.guests where invitation_id = '${id}';`)).toBe('0');

    // ---- restore (skip existing) -----------------------------------------
    await page.getByLabel('Backup file').setInputFiles(file);
    const preview = page.getByTestId('restore-preview');
    await expect(preview).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('preview-new-invitations')).toHaveText('1');
    await expect(page.getByTestId('preview-new-guests')).toHaveText('2');
    await expect(preview.getByRole('listitem').filter({ hasText: 'E2E Backup party' })).toContainText(
      'missing',
    );
    await expect(page.getByLabel(/Only add what is missing/)).toBeChecked();
    await page.getByRole('button', { name: 'Restore backup' }).click();
    await expect(page.getByTestId('restore-result')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('result-added-guests')).toHaveText('2');
    expect(snapshot(id)).toBe(before);

    // ---- restore again as a new copy (only this invitation) --------------
    const subset: Backup = {
      ...backup,
      tables: {
        invitations: backup.tables.invitations!.filter((r) => r.id === id),
        ...Object.fromEntries(
          CHILD_TABLES.filter((t) => backup.tables[t]).map((t) => [
            t,
            backup.tables[t]!.filter((r) => r.invitation_id === id),
          ]),
        ),
      },
    };
    await page.getByRole('button', { name: 'Restore another backup' }).click();
    await page.getByLabel('Backup file').setInputFiles({
      name: 'e2e-subset.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(subset)),
    });
    await expect(page.getByTestId('restore-preview')).toBeVisible({ timeout: 15_000 });
    await page.getByLabel(/Restore invitations as new copies/).check();
    await page.getByRole('button', { name: 'Restore backup' }).click();
    await expect(page.getByTestId('restore-result')).toContainText(`/${SLUG}-restored`, { timeout: 15_000 });

    expect(
      sql(`
        select i.status || '|' || (select count(*) from public.guests g where g.invitation_id = i.id
                                     and g.code not in ('E2EBK001', 'E2EBK002'))
               || '|' || (select count(*) from public.rsvp_responses r join public.guests g on g.id = r.guest_id
                          where r.invitation_id = i.id)
        from public.invitations i where i.slug = '${SLUG}-restored';`),
    ).toBe('draft|2|1');
    expect(snapshot(id)).toBe(before); // the original is untouched
  });
});
