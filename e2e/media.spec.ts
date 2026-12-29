import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, seedInvitation } from './support/invitations';
import { localSupabaseEnv, sql } from './support/localSupabase';

/**
 * M5 media library against the LOCAL Supabase stack: real uploads to the
 * local storage bucket, client-side optimisation, delete protection and the
 * builder's media picker.
 */
const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname;

async function uploadFiles(page: Page, files: Parameters<Page['setInputFiles']>[1]) {
  await page.getByTestId('file-input').setInputFiles(files);
}

/** Records a short WebM clip in the browser (no ffmpeg needed). */
async function recordWebm(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    const stream = canvas.captureStream(15);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    rec.start(100);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = `hsl(${i * 30}, 70%, 60%)`;
      ctx.fillRect(0, 0, 320, 240);
      await new Promise((r) => setTimeout(r, 70));
    }
    rec.stop();
    await done;
    const buf = await new Blob(chunks, { type: 'video/webm' }).arrayBuffer();
    let s = '';
    for (const byte of new Uint8Array(buf)) s += String.fromCharCode(byte);
    return btoa(s);
  });
  return Buffer.from(b64, 'base64');
}

test.describe('media library', () => {
  test.beforeEach(async ({ page }) => {
    cleanupE2eData();
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
  });
  test.afterAll(() => cleanupE2eData());

  test('uploads photos: optimised to WebP, EXIF orientation applied, GPS stripped; rejects fakes', async ({
    page,
  }) => {
    await page.goto('admin/media/uploads');
    await expect(page.getByRole('heading', { name: 'Media library' })).toBeVisible();
    await uploadFiles(page, [
      fixture('e2e-gps-photo.jpg'),
      fixture('e2e-square.png'),
      fixture('e2e-fake.jpg'),
    ]);

    const rows = page.getByTestId('upload-row');
    await expect(rows).toHaveCount(3);
    await expect(page.locator('[data-testid="upload-row"][data-status="done"]')).toHaveCount(2, {
      timeout: 30_000,
    });
    const failed = page.locator('[data-testid="upload-row"][data-status="error"]');
    await expect(failed).toHaveCount(1);
    await expect(failed).toContainText('not supported');

    const row = sql(
      `select mime_type || '|' || width || 'x' || height || '|' || storage_key || '|' || coalesce(variants->'thumb'->>'url', '')
       from public.media_files where original_name = 'e2e-gps-photo.jpg';`,
    );
    const [mime, size, key, thumbUrl] = row.split('|');
    expect(mime).toBe('image/webp');
    // 640x480 with EXIF orientation 6 (rotate 90°) => portrait
    expect(size).toBe('480x640');
    expect(thumbUrl).toContain('/thumb.webp');

    const { API_URL } = localSupabaseEnv();
    const res = await fetch(`${API_URL}/storage/v1/object/public/media/${key}`);
    expect(res.status).toBe(200);
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(8, 12).toString('latin1')).toBe('WEBP');
    expect(bytes.includes(Buffer.from('Exif'))).toBe(false);
    expect(bytes.includes(Buffer.from('E2E Camera'))).toBe(false);

    // grid shows the two photos; details drawer shows dimensions
    await page.goto('admin/media/photos');
    await expect(page.getByTestId('media-tile')).toHaveCount(2);
    await page.getByRole('button', { name: /open details for e2e-gps-photo/i }).click();
    await expect(page.getByTestId('media-details')).toContainText('480 × 640px');
    await page.getByLabel('Caption').fill('E2E beach day');
    await page.getByRole('button', { name: 'Save details' }).click();
    await expect
      .poll(() => sql(`select caption from public.media_files where original_name = 'e2e-gps-photo.jpg';`))
      .toBe('E2E beach day');
  });

  test('uploads a video and embeds a YouTube link', async ({ page }) => {
    await page.goto('admin/media/videos');
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    const webm = await recordWebm(page);
    await uploadFiles(page, { name: 'e2e-clip.webm', mimeType: 'video/webm', buffer: webm });
    await expect(page.locator('[data-testid="upload-row"][data-status="done"]')).toHaveCount(1, {
      timeout: 30_000,
    });
    expect(
      sql(`select kind || '|' || mime_type from public.media_files where original_name = 'e2e-clip.webm';`),
    ).toBe('video|video/webm');

    await page.getByRole('button', { name: 'Add YouTube / Vimeo' }).click();
    await page.getByLabel('Video link').fill('https://youtu.be/e2eVid12345');
    await page.getByRole('button', { name: 'Add video' }).click();
    await expect(
      page.getByRole('button', { name: /open details for youtube video e2eVid12345/i }),
    ).toBeVisible();
    expect(sql(`select embed_url from public.media_files where original_name like '%e2eVid12345';`)).toBe(
      'https://www.youtube.com/watch?v=e2eVid12345',
    );
  });

  test('delete is blocked while an active invitation uses the file, allowed once it is trashed', async ({
    page,
  }) => {
    await page.goto('admin/media/uploads');
    await uploadFiles(page, [fixture('e2e-square.png')]);
    await expect(page.locator('[data-testid="upload-row"][data-status="done"]')).toHaveCount(1, {
      timeout: 30_000,
    });
    const mediaId = sql(`select id from public.media_files where original_name = 'e2e-square.png';`);
    const invId = seedInvitation({
      slug: 'e2e-media-use',
      title: 'E2E Media use',
      sections: ['hero', 'footer'],
    });
    sql(`update public.invitation_sections set content = jsonb_build_object('image', 'https://x.test/a.webp',
           'imageMeta', jsonb_build_object('mediaId', '${mediaId}', 'role', 'hero'))
         where invitation_id = '${invId}' and type = 'hero';`);

    await page.goto('admin/media');
    await page.getByRole('button', { name: /open details for e2e-square/i }).click();
    await expect(page.getByTestId('where-used')).toContainText('E2E Media use');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Delete file' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'used by' })).toContainText('E2E Media use');
    expect(sql(`select count(*) from public.media_files where id = '${mediaId}';`)).toBe('1');

    sql(`update public.invitations set deleted_at = now() where id = '${invId}';`);
    await page.goto('admin/media');
    await page.getByRole('button', { name: /open details for e2e-square/i }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Delete file' }).click();
    await expect
      .poll(() => sql(`select count(*) from public.media_files where id = '${mediaId}';`))
      .toBe('0');
  });

  test('builder: pick a library photo for the hero and keep media_usages in sync', async ({ page }) => {
    await page.goto('admin/media/uploads');
    await uploadFiles(page, [fixture('e2e-square.png')]);
    await expect(page.locator('[data-testid="upload-row"][data-status="done"]')).toHaveCount(1, {
      timeout: 30_000,
    });
    const mediaId = sql(`select id from public.media_files where original_name = 'e2e-square.png';`);
    const invId = seedInvitation({
      slug: 'e2e-media-pick',
      title: 'E2E Media pick',
      sections: ['hero', 'footer'],
    });

    await page.goto(`admin/invitations/${invId}/edit?step=content`);
    await page.locator('button[aria-expanded]', { hasText: 'Hero banner' }).click();
    await page.getByRole('button', { name: 'Choose Photo', exact: true }).click();
    const picker = page.getByTestId('media-picker');
    await picker.getByRole('button', { name: /open details for e2e-square/i }).click();
    await page.getByRole('button', { name: 'Use selected' }).click();
    await expect(page.getByTestId('media-field').first()).toContainText('From media library');
    await expect(page.getByTestId('autosave-status')).toHaveAttribute('data-status', 'saved', {
      timeout: 15_000,
    });
    await expect
      .poll(() =>
        sql(
          `select count(*) from public.media_usages where invitation_id = '${invId}' and media_id = '${mediaId}';`,
        ),
      )
      .toBe('1');
    expect(sql(`select role from public.media_usages where invitation_id = '${invId}';`)).toBe('hero');
    expect(readFileSync(fixture('e2e-square.png')).length).toBeGreaterThan(0);
  });
});
