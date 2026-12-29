import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';
import { anonRest, callRsvpFunction, localSupabaseEnv, sql } from './support/localSupabase';

/**
 * M7/M8: private-invitation hardening, wishes, sharing + QR, link-preview
 * pre-render, CSP, countdown/maps and privacy tools - LOCAL stack only.
 */
const CODE = 'E2ESHARE7';

async function openInvite(page: Page, path: string) {
  await page.goto(path);
  const open = page.getByTestId('open-invitation');
  await expect(page.getByTestId('invitation')).toBeVisible();
  if (await open.isVisible().catch(() => false)) await open.click();
}

function pngSize(buf: Buffer): { w: number; h: number } {
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

test.describe('sharing, privacy & public site', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('private invitation content is served only for a valid guest code', async ({ browser }) => {
    const id = seedInvitation({
      slug: 'e2e-private',
      title: 'E2E Secret party',
      status: 'published',
      celebrant: 'Secret Sam',
      sections: ['hero', 'rsvp', 'footer'],
    });
    sql(`update public.invitations set visibility = 'private' where id = '${id}';
         update public.rsvp_settings set enabled = true where invitation_id = '${id}';
         insert into public.guests (invitation_id, name, code, allowed_seats) values ('${id}', 'Pia Private', '${CODE}', 2);`);

    // anon REST: nothing about the private invitation leaks
    for (const path of [
      `invitations?select=title&slug=eq.e2e-private`,
      `event_details?select=celebrant_name&invitation_id=eq.${id}`,
      `invitation_sections?select=type&invitation_id=eq.${id}`,
    ]) {
      const r = await anonRest(path);
      expect(r.status, path).toBe(200);
      expect(JSON.parse(r.text), path).toEqual([]);
    }
    // the Edge Function needs the right code
    expect((await callRsvpFunction({ action: 'invitation', slug: 'e2e-private' })).json.error).toBe(
      'CODE_REQUIRED',
    );
    expect(
      (await callRsvpFunction({ action: 'invitation', slug: 'e2e-private', code: 'WRONG234' })).json.error,
    ).toBe('INVALID_CODE');

    const ctx = await guestContext(browser);
    const page = await ctx.newPage();
    await page.goto('invite/e2e-private');
    await expect(page.getByRole('heading', { name: 'This is a private invitation' })).toBeVisible();
    await expect(page.getByText('Secret Sam')).toHaveCount(0);
    await page.goto('invite/e2e-private?g=WRONG234');
    await expect(page.getByRole('heading', { name: 'This personal link isn’t valid' })).toBeVisible();

    await openInvite(page, `invite/e2e-private?g=${CODE.toLowerCase()}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Secret Sam');
    await expect(page.getByLabel('Full name')).toHaveValue('Pia Private');
    await ctx.close();
  });

  test('wishes wall: guest sends a wish, it stays hidden until the admin approves it', async ({
    page,
    browser,
  }) => {
    const id = seedInvitation({
      slug: 'e2e-wishes',
      title: 'E2E Wishes party',
      status: 'published',
      sections: ['hero', 'wishes', 'footer'],
    });
    const ctx = await guestContext(browser);
    const guest = await ctx.newPage();
    await openInvite(guest, 'invite/e2e-wishes');
    const form = guest.getByTestId('wish-form');
    await form.getByLabel('Your name').fill('Tita Baby');
    await form.getByLabel('Your wish').fill('Happy birthday, little one! 🎉');
    await guest.waitForTimeout(2600); // anti-bot minimum fill time
    await form.getByRole('button', { name: 'Send wish' }).click();
    await expect(guest.getByTestId('wish-sent')).toBeVisible();
    expect(sql(`select status || '|' || name from public.wishes where invitation_id = '${id}';`)).toBe(
      'pending|Tita Baby',
    );
    // not public yet
    await guest.reload();
    await expect(guest.getByText('Happy birthday, little one!')).toHaveCount(0);
    expect(JSON.parse((await anonRest(`wishes?select=message&invitation_id=eq.${id}`)).text)).toEqual([]);

    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto('admin/wishes');
    const item = page.getByTestId('wish-item').filter({ hasText: 'Tita Baby' });
    await expect(item).toContainText('E2E Wishes party');
    await item.getByRole('button', { name: /Approve wish from Tita Baby/ }).click();
    await expect(page.getByText(/Wish approved/)).toBeVisible();

    await guest.reload();
    await openInvite(guest, 'invite/e2e-wishes');
    await expect(guest.getByTestId('wishes-list')).toContainText('Happy birthday, little one!');
    // anon may read only display columns
    const cols = await anonRest(`wishes?select=ip_hash&invitation_id=eq.${id}`);
    expect(cols.status).toBeGreaterThanOrEqual(400);
    await ctx.close();
  });

  test('step 6: QR preview + PNG (1024 px) / SVG downloads, share links, honest link-preview status', async ({
    page,
  }) => {
    const id = seedInvitation({ slug: 'e2e-share', title: 'E2E Share & “Party”', status: 'published' });
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/invitations/${id}/edit?step=publish`);
    const card = page.getByTestId('share-card');
    await expect(card.getByTestId('qr-preview')).toBeVisible();

    const [png] = await Promise.all([
      page.waitForEvent('download'),
      card.getByTestId('qr-download-png').click(),
    ]);
    expect(png.suggestedFilename()).toBe('e2e-share-qr.png');
    const size = pngSize(readFileSync((await png.path())!));
    expect(size).toEqual({ w: 1024, h: 1024 });
    const [svg] = await Promise.all([
      page.waitForEvent('download'),
      card.getByTestId('qr-download-svg').click(),
    ]);
    expect(svg.suggestedFilename()).toBe('e2e-share-qr.svg');
    expect(readFileSync((await svg.path())!, 'utf8')).toMatch(/^<svg[^>]+viewBox="0 0 \d+ \d+"/);

    // link preview status never claims an instant refresh that is not configured
    const status = page.getByTestId('link-preview-status');
    await expect(status.getByTestId('instant-refresh')).toHaveText('Not set up');
    await expect(status).toContainText('refresh automatically within about 30 minutes');

    await card.getByRole('button', { name: 'Share invitation…' }).click();
    const panel = page.getByTestId('share-panel');
    const url = 'https://myspecialdayinvitation.github.io/invitation-platform/invite/e2e-share';
    await expect(panel.getByTestId('share-url')).toHaveValue(url);
    const wa = await panel.getByTestId('share-whatsapp').getAttribute('data-href');
    expect(wa).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(wa!.split('text=')[1]!)).toContain(url);
    expect(decodeURIComponent(wa!)).toContain('E2E Share & “Party”');
    expect(await panel.getByTestId('share-viber').getAttribute('data-href')).toMatch(
      /^viber:\/\/forward\?text=/,
    );
    expect(await panel.getByTestId('share-messenger').getAttribute('data-href')).toContain(
      `sharer.php?u=${encodeURIComponent(url)}`,
    );
    expect(await panel.getByTestId('share-email').getAttribute('data-href')).toMatch(
      /^mailto:\?subject=Invitation%3A/,
    );
    await panel.getByTestId('share-copy-link').click();
    await expect(page.getByText('Link copied')).toBeVisible();
  });

  test('guest row: personalised message with the private link and a per-guest QR', async ({ page }) => {
    const id = seedInvitation({ slug: 'e2e-guestshare', title: 'E2E Guest share', status: 'published' });
    sql(`insert into public.guests (invitation_id, name, code, allowed_seats, plus_one_allowed, phone)
         values ('${id}', 'Maria Clara Santos', '${CODE}', 2, true, '+63 917 555 0101');`);
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/guests/${id}`);
    await page.getByRole('button', { name: 'Actions for Maria Clara Santos' }).click();
    await page.getByRole('menuitem', { name: 'Send invitation / QR' }).click();
    const panel = page.getByTestId('share-panel');
    const link = `https://myspecialdayinvitation.github.io/invitation-platform/invite/e2e-guestshare?g=${CODE}`;
    await expect(panel.getByTestId('share-url')).toHaveValue(link);
    await expect(panel.getByTestId('share-message')).toHaveValue(/^Hi Maria!/);
    await expect(panel.getByTestId('share-message')).toHaveValue(/Seats reserved for you: 3/);
    await panel.getByLabel('Message template').selectOption('formal');
    await expect(panel.getByTestId('share-message')).toHaveValue(/^Dear Maria Clara Santos,/);
    const wa = await panel.getByTestId('share-whatsapp').getAttribute('data-href');
    expect(wa).toMatch(/^https:\/\/wa\.me\/639175550101\?text=/);
    expect(decodeURIComponent(wa!)).toContain(link);
    await expect(panel.getByTestId('qr-preview')).toBeVisible();
    const [png] = await Promise.all([
      page.waitForEvent('download'),
      panel.getByTestId('qr-download-png').click(),
    ]);
    expect(png.suggestedFilename()).toBe('e2e-guestshare-mariaclarasantos-qr.png');
  });

  test('invitation list row action opens the share dialog', async ({ page }) => {
    seedInvitation({ slug: 'e2e-rowshare', title: 'E2E Row share', status: 'published' });
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto('admin/invitations?q=e2e-rowshare');
    await page.getByRole('button', { name: 'More actions for E2E Row share' }).click();
    await page.getByRole('menuitem', { name: 'Share & QR code' }).click();
    await expect(page.getByTestId('share-panel').getByTestId('share-url')).toHaveValue(
      /invite\/e2e-rowshare$/,
    );
  });

  test('countdown start/end messages and directions links for address and coordinates', async ({
    browser,
  }) => {
    const live = seedInvitation({
      slug: 'e2e-live',
      title: 'E2E Live',
      status: 'published',
      startAt: new Date(Date.now() - 30 * 60_000).toISOString(),
      sections: ['hero', 'countdown', 'map', 'footer'],
    });
    seedInvitation({
      slug: 'e2e-ended',
      title: 'E2E Ended',
      status: 'published',
      startAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      sections: ['hero', 'countdown', 'footer'],
    });
    sql(`update public.invitation_sections set content = '{"liveMessage":"We are celebrating right now!"}'
         where invitation_id = '${live}' and type = 'countdown';`);
    const ctx = await guestContext(browser);
    const page = await ctx.newPage();
    await openInvite(page, 'invite/e2e-live');
    await expect(page.getByTestId('countdown')).toHaveAttribute('data-phase', 'live');
    await expect(page.getByTestId('countdown')).toHaveText('We are celebrating right now!');
    // address-based directions
    const q = encodeURIComponent('Garden Pavilion, 123 Rose Street, Makati City');
    await expect(page.getByRole('link', { name: 'Google Maps' })).toHaveAttribute(
      'href',
      new RegExp(`^https://www\\.google\\.com/maps/dir/\\?api=1&destination=.*Makati`),
    );
    const apple = await page.getByRole('link', { name: 'Apple Maps' }).getAttribute('href');
    expect(apple!.startsWith('https://maps.apple.com/?daddr=')).toBe(true);
    expect(decodeURIComponent(apple!)).toContain('123 Rose Street');
    expect(await page.getByRole('link', { name: 'Waze' }).getAttribute('href')).toMatch(
      /^https:\/\/waze\.com\/ul\?q=.*&navigate=yes$/,
    );
    expect(q.length).toBeGreaterThan(0);

    // coordinates win when set
    sql(
      `update public.event_details set latitude = 14.5547, longitude = 121.0244 where invitation_id = '${live}';`,
    );
    await openInvite(page, 'invite/e2e-live');
    await expect(page.getByRole('link', { name: 'Waze' })).toHaveAttribute(
      'href',
      'https://waze.com/ul?ll=14.5547%2C121.0244&navigate=yes',
    );
    await expect(page.getByRole('link', { name: 'Google Maps' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=14.5547%2C121.0244',
    );

    await openInvite(page, 'invite/e2e-ended');
    await expect(page.getByTestId('countdown')).toHaveAttribute('data-phase', 'ended');
    await expect(page.getByTestId('countdown')).toHaveText('Thank you for celebrating with us!');
    await ctx.close();
  });

  test('privacy notice page, data export / erasure for one guest, and retention purge', async ({
    page,
    browser,
  }) => {
    const ctx = await guestContext(browser);
    const guest = await ctx.newPage();
    await guest.goto('privacy');
    await expect(guest.getByRole('heading', { level: 1, name: 'Privacy notice for guests' })).toBeVisible();
    await expect(guest.getByText(/Republic Act No\. 10173/)).toBeVisible();
    await ctx.close();

    const id = seedInvitation({
      slug: 'e2e-privacy',
      title: 'E2E Privacy',
      status: 'published',
      startAt: new Date(Date.now() - 400 * 86_400_000).toISOString(),
    });
    sql(`insert into public.guests (invitation_id, name, email, code) values
           ('${id}', 'Ana Export', 'ana@example.com', 'E2EPRIV1'),
           ('${id}', 'Ben Erase', 'ben@example.com', 'E2EPRIV2');
         insert into public.rsvp_responses (invitation_id, guest_id, respondent_name, respondent_email, attendance, attendee_count, source)
         select '${id}', id, name, email, 'accept', 1, 'manual' from public.guests where invitation_id = '${id}';`);
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/guests/${id}`);

    await page.getByRole('button', { name: 'Actions for Ana Export' }).click();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Export personal data (JSON)' }).click(),
    ]);
    expect(dl.suggestedFilename()).toBe('guest-data-E2EPRIV1.json');
    const exported = JSON.parse(readFileSync((await dl.path())!, 'utf8'));
    expect(exported.guest.email).toBe('ana@example.com');
    expect(exported.rsvp_responses).toHaveLength(1);
    expect(exported.rsvp_responses[0].ip_hash).toBeUndefined();

    await page.getByRole('button', { name: 'Actions for Ben Erase' }).click();
    await page.getByRole('menuitem', { name: 'Erase all personal data…' }).click();
    await page.getByRole('button', { name: 'Erase permanently' }).click();
    await expect(page.getByText(/Erased Ben Erase/)).toBeVisible();
    expect(sql(`select count(*) from public.guests where code = 'E2EPRIV2';`)).toBe('0');
    expect(
      sql(`select count(*) from public.rsvp_responses where respondent_email = 'ben@example.com';`),
    ).toBe('0');

    // retention purge: preview first, then confirm
    await page.goto('admin/settings');
    const card = page.getByTestId('retention-card');
    await card.getByLabel('Days after the event').fill('365');
    await card.getByRole('button', { name: 'Check what would be removed' }).click();
    await expect(card.getByTestId('purge-preview')).toContainText('E2E Privacy');
    expect(sql(`select email from public.guests where code = 'E2EPRIV1';`)).toBe('ana@example.com');
    await card.getByRole('button', { name: 'Remove this guest data…' }).click();
    await page.getByRole('button', { name: 'Remove permanently' }).click();
    await expect(page.getByText(/Anonymised \d+ guest/)).toBeVisible();
    expect(
      sql(`select name || '|' || coalesce(email, '-') from public.guests where code = 'E2EPRIV1';`),
    ).toBe('Removed guest|-');
    expect(sql(`select attendee_count from public.rsvp_responses where invitation_id = '${id}';`)).toBe('1');
    await expect(
      page.getByTestId('session-card').getByRole('button', { name: 'Sign out on all devices' }),
    ).toBeVisible();
  });

  test('build: link-preview pages for public invitations only, CSP without inline scripts, SPA still boots', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    seedInvitation({
      slug: 'e2e-og-public',
      title: 'E2E OG Public',
      status: 'published',
      celebrant: 'Olivia',
    });
    const priv = seedInvitation({
      slug: 'e2e-og-private',
      title: 'E2E OG Private',
      status: 'published',
      celebrant: 'Hidden Name',
    });
    sql(`update public.invitations set visibility = 'private' where id = '${priv}';`);
    seedInvitation({ slug: 'e2e-og-draft', title: 'E2E OG Draft', status: 'draft' });

    const out = '/tmp/e2e-dist';
    rmSync(out, { recursive: true, force: true });
    const sb = localSupabaseEnv();
    const env = { ...process.env, VITE_SUPABASE_URL: sb.API_URL, VITE_SUPABASE_ANON_KEY: sb.ANON_KEY };
    execSync(`npx vite build --outDir ${out} --emptyOutDir`, { env, stdio: 'pipe' });
    const log = execSync(`node scripts/prerender-invitations.ts ${out}`, { env, encoding: 'utf8' });
    expect(log).toMatch(/Link-preview pages written: \d+/);

    expect(existsSync(`${out}/invite/e2e-og-public/index.html`)).toBe(true);
    expect(existsSync(`${out}/invite/e2e-og-private/index.html`)).toBe(false);
    expect(existsSync(`${out}/invite/e2e-og-draft/index.html`)).toBe(false);
    const html = readFileSync(`${out}/invite/e2e-og-public/index.html`, 'utf8');
    expect(html).toContain('<title>E2E OG Public · Olivia</title>');
    expect(html).toContain(
      '<meta property="og:url" content="https://myspecialdayinvitation.github.io/invitation-platform/invite/e2e-og-public/" />',
    );
    expect(html).toContain(
      'og:image" content="https://myspecialdayinvitation.github.io/invitation-platform/og/',
    );
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    const notFound = readFileSync(`${out}/404.html`, 'utf8');
    expect(notFound).toContain('You&#39;re invited · My Special Day');
    expect(notFound).not.toContain('Hidden Name');
    for (const f of [`${out}/index.html`, `${out}/404.html`, `${out}/invite/e2e-og-public/index.html`]) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/<script>[^<]/);
    }

    // Serve the build (static, like GitHub Pages) and check the pre-rendered page boots under the CSP
    let server: ChildProcess | null = null;
    try {
      server = spawn('npx', ['vite', 'preview', '--outDir', out, '--port', '4174', '--strictPort'], {
        env,
        stdio: 'ignore',
      });
      await expect
        .poll(
          async () =>
            (await fetch('http://127.0.0.1:4174/invitation-platform/').catch(() => null))?.status ?? 0,
          {
            timeout: 30_000,
          },
        )
        .toBe(200);
      const ctx = await guestContext(browser, { baseURL: 'http://127.0.0.1:4174/invitation-platform/' });
      const page = await ctx.newPage();
      const violations: string[] = [];
      page.on('console', (m) => {
        if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
      });
      await openInvite(page, 'invite/e2e-og-public/');
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Olivia');
      await page.goto('admin/login');
      await expect(page.getByLabel('Email')).toBeVisible();
      expect(violations).toEqual([]);
      await ctx.close();
    } finally {
      server?.kill();
    }
  });
});
