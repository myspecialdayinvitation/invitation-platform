import { expect, test, type Page } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';
import { anonRest, callRsvpFunction, sql } from './support/localSupabase';

/**
 * M6 guests & RSVP against the LOCAL stack, including the submit-rsvp Edge
 * Function (`npx supabase functions serve`).
 */
const SLUG = 'e2e-rsvp';
const CODE = 'E2EGUEST7';

function seedRsvpInvitation(opts: { visibility?: 'public' | 'private'; deadline?: string | null } = {}) {
  const id = seedInvitation({
    slug: SLUG,
    title: 'E2E RSVP party',
    status: 'published',
    sections: ['hero', 'rsvp', 'footer'],
  });
  sql(`
    update public.invitations set visibility = '${opts.visibility ?? 'public'}' where id = '${id}';
    update public.rsvp_settings set enabled = true, max_per_guest = 2, allow_plus_one = false,
      attendance_options = '{accept,decline}', collect_email = true, collect_message = true,
      deadline = ${opts.deadline ? `'${opts.deadline}'` : 'null'}
    where invitation_id = '${id}';
    insert into public.guests (invitation_id, name, code, allowed_seats, plus_one_allowed, table_name)
    values ('${id}', 'Lola Nena', '${CODE}', 2, true, 'Table 1'),
           ('${id}', 'Tito Boy', 'E2EGUEST8', 1, false, 'Table 2');`);
  return id;
}

async function openInvite(page: Page, query = '') {
  await page.goto(`invite/${SLUG}${query}`);
  const open = page.getByTestId('open-invitation');
  await expect(page.getByTestId('invitation')).toBeVisible();
  if (await open.isVisible().catch(() => false)) await open.click();
  await expect(page.getByTestId('rsvp-form').or(page.getByTestId('rsvp-confirmation'))).toBeVisible({
    timeout: 15_000,
  });
}

/** The form enforces a minimum fill time (anti-bot), so wait a moment before sending. */
async function send(page: Page, label = /send rsvp|update my rsvp/i) {
  await page.waitForTimeout(2600);
  await page.getByRole('button', { name: label }).click();
}

test.describe('guests & RSVP', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('anonymous guest RSVPs on the public link; a second submit updates instead of duplicating', async ({
    browser,
  }) => {
    const id = seedRsvpInvitation();
    const ctx = await guestContext(browser);
    const page = await ctx.newPage();
    await openInvite(page);
    await page.getByLabel('Full name').fill('Ana Public');
    await page.getByLabel('Email (optional)').fill('ana.e2e@example.com');
    await page.getByLabel('Joyfully accept').check();
    await page.getByLabel(/number of guests/i).selectOption('2');
    await page.getByLabel(/I agree to the privacy notice/).check();
    await expect(page.getByText(/Republic Act No\. 10173/)).toBeVisible();
    await send(page);
    await expect(page.getByTestId('rsvp-confirmation')).toContainText('Thank you for your RSVP!');
    expect(sql(`select count(*) from public.rsvp_responses where invitation_id = '${id}';`)).toBe('1');
    expect(
      sql(`select count(*) from public.notifications where invitation_id = '${id}' and type = 'rsvp.new';`),
    ).toBe('1');

    // same device comes back: previous answer, edit -> decline
    await page.reload();
    await openInvite(page);
    await expect(page.getByTestId('rsvp-confirmation')).toContainText('You have already replied');
    await page.getByRole('button', { name: 'Edit my response' }).click();
    await page.getByLabel('Regretfully decline').check();
    await page.getByLabel(/I agree to the privacy notice/).check();
    await send(page);
    await expect(page.getByTestId('rsvp-confirmation')).toContainText('Your RSVP was updated');
    expect(
      sql(
        `select count(*) || '|' || min(attendance::text) from public.rsvp_responses where invitation_id = '${id}';`,
      ),
    ).toBe('1|decline');

    // a different device with the same email also updates (no duplicate)
    const ctx2 = await guestContext(browser);
    const p2 = await ctx2.newPage();
    await openInvite(p2);
    await p2.getByLabel('Full name').fill('Ana Again');
    await p2.getByLabel('Email (optional)').fill('ANA.e2e@example.com');
    await p2.getByLabel('Joyfully accept').check();
    await p2.getByLabel(/I agree to the privacy notice/).check();
    await send(p2);
    await expect(p2.getByTestId('rsvp-confirmation')).toContainText('updated');
    expect(sql(`select count(*) from public.rsvp_responses where invitation_id = '${id}';`)).toBe('1');
    await ctx.close();
    await ctx2.close();
  });

  test('private link prefills the guest and enforces their seat limit', async ({ browser }) => {
    const id = seedRsvpInvitation({ visibility: 'private' });
    const ctx = await guestContext(browser);
    const page = await ctx.newPage();

    // private invitation without a code
    await page.goto(`invite/${SLUG}`);
    await expect(page.getByRole('heading', { name: 'This is a private invitation' })).toBeVisible();

    await openInvite(page, `?g=${CODE.toLowerCase()}`);
    await expect(page.getByLabel('Full name')).toHaveValue('Lola Nena');
    await expect(page.getByLabel('Full name')).toHaveAttribute('readonly', '');
    await expect(page.getByTestId('rsvp-guest')).toContainText('up to 3 guests');
    await page.getByLabel('Joyfully accept').check();
    const count = page.getByLabel(/number of guests/i);
    await expect(count.locator('option')).toHaveCount(3);
    await count.selectOption('3');
    await page.getByLabel('Companion 1 name').fill('Lolo Ben');
    await page.getByLabel(/I agree to the privacy notice/).check();
    await send(page);
    await expect(page.getByTestId('rsvp-confirmation')).toContainText('Lolo Ben');
    expect(
      sql(`select attendee_count || '|' || (companions->>0) from public.rsvp_responses r join public.guests g on g.id = r.guest_id
           where g.code = '${CODE}';`),
    ).toBe('3|Lolo Ben');

    // server-side limits (bypassing the UI)
    const base = {
      action: 'submit',
      slug: SLUG,
      started_at: Date.now() - 10_000,
      attendance: 'accept',
      consent: true,
      name: 'X',
    };
    const over = await callRsvpFunction({ ...base, code: CODE, attendee_count: 4 });
    expect(over.status).toBe(422);
    expect(over.json).toMatchObject({ error: 'TOO_MANY', max: 3 });
    const noCode = await callRsvpFunction({ ...base, attendee_count: 1 });
    expect(noCode.json.error).toBe('CODE_REQUIRED');
    const badCode = await callRsvpFunction({ ...base, code: 'NOPE2345', attendee_count: 1 });
    expect(badCode.json.error).toBe('INVALID_CODE');
    const tooFast = await callRsvpFunction({
      ...base,
      code: CODE,
      attendee_count: 1,
      started_at: Date.now(),
    });
    expect(tooFast.json.error).toBe('TOO_FAST');
    const honeypot = await callRsvpFunction({ ...base, code: CODE, attendee_count: 1, website: 'spam' });
    expect(honeypot.status).toBe(200);
    expect(sql(`select count(*) from public.rsvp_responses where invitation_id = '${id}';`)).toBe('1');
    await ctx.close();
  });

  test('public link limit, deadline closes the form, unknown slug is rejected', async ({ browser }) => {
    const id = seedRsvpInvitation();
    const base = {
      action: 'submit',
      slug: SLUG,
      started_at: Date.now() - 10_000,
      attendance: 'accept',
      consent: true,
      name: 'X',
    };
    expect((await callRsvpFunction({ ...base, attendee_count: 3 })).json.error).toBe('TOO_MANY');
    expect(
      (await callRsvpFunction({ ...base, slug: 'e2e-does-not-exist', attendee_count: 1 })).json.error,
    ).toBe('NOT_FOUND');

    sql(
      `update public.rsvp_settings set deadline = now() - interval '1 hour' where invitation_id = '${id}';`,
    );
    const ctx = await guestContext(browser);
    const page = await ctx.newPage();
    await page.goto(`invite/${SLUG}`);
    const open = page.getByTestId('open-invitation');
    await expect(page.getByTestId('invitation')).toBeVisible();
    if (await open.isVisible().catch(() => false)) await open.click();
    await expect(page.getByTestId('rsvp-blocked')).toContainText('RSVP is closed');
    expect((await callRsvpFunction({ ...base, attendee_count: 1 })).json.error).toBe('CLOSED');
    await ctx.close();
  });

  test('guest privacy: anonymous REST cannot read guests or responses', async () => {
    seedRsvpInvitation();
    sql(`insert into public.rsvp_responses (invitation_id, respondent_name, attendance, attendee_count)
         select id, 'Secret Person', 'accept', 1 from public.invitations where slug = '${SLUG}';`);
    for (const table of ['guests', 'rsvp_responses', 'notifications', 'rsvp_rate_events']) {
      const r = await anonRest(`${table}?select=*`);
      expect(r.status, table).not.toBe(200);
      expect(r.text).not.toContain('Lola Nena');
      expect(r.text).not.toContain('Secret Person');
    }
    const rpc = await anonRest('rpc/rsvp_stats');
    expect(rpc.status).not.toBe(200);
  });

  test('admin: dashboard and reports update, notifications, CSV import/export, manual RSVP and check-in', async ({
    page,
  }) => {
    const id = seedRsvpInvitation();
    const before = Number(
      sql(`select count(*) from public.rsvp_responses r join public.invitations i on i.id = r.invitation_id
                               where r.deleted_at is null and not r.is_test and i.deleted_at is null;`),
    );
    // a guest replies through the Edge Function
    const r = await callRsvpFunction({
      action: 'submit',
      slug: SLUG,
      code: 'E2EGUEST8',
      started_at: Date.now() - 10_000,
      attendance: 'accept',
      attendee_count: 1,
      consent: true,
      name: '',
    });
    expect(r.status).toBe(200);

    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await expect(page.getByTestId('stat-replies-value')).toHaveText(String(before + 1));
    await expect(page.getByTestId('recent-replies')).toContainText('Tito Boy');
    await expect(page.getByTestId('notification-count').first()).toBeVisible();

    await page.getByTestId('notification-bell').first().click();
    await expect(page.getByTestId('notification-item').first()).toContainText('Tito Boy');
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(page.getByTestId('notification-count')).toHaveCount(0);

    // guest list
    await page.goto(`admin/guests/${id}`);
    await expect(page.getByTestId('guest-row')).toHaveCount(2);
    await expect(page.getByTestId('guest-row').filter({ hasText: 'Tito Boy' })).toContainText('Attending');

    // CSV import: 2 valid, 1 invalid email, 1 duplicate of an existing guest
    await page.getByRole('button', { name: 'Import CSV' }).click();
    const csv =
      'Full Name,E-mail,Pax,Table\nMaria Santos,maria@example.com,2,Table 3\nJose Reyes,,1,\nBad Row,not-an-email,1,\nLola Nena,,1,\n';
    await page
      .getByTestId('csv-input')
      .setInputFiles({ name: 'guests.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await expect(page.getByTestId('csv-summary')).toContainText('2 ready');
    await expect(page.getByTestId('csv-summary')).toContainText('1 with errors');
    await expect(page.getByTestId('csv-summary')).toContainText('1 duplicate');
    await page.getByRole('button', { name: 'Import 2 guest(s)' }).click();
    await expect(page.getByTestId('guest-row')).toHaveCount(4);
    expect(sql(`select code ~ '^[A-Z0-9]{8}$' from public.guests where name = 'Maria Santos';`)).toBe('t');

    // filters
    await page.getByLabel('RSVP status').selectOption('pending');
    await expect(page.getByTestId('guest-row')).toHaveCount(3);
    await page.getByLabel('RSVP status').selectOption('all');

    // export (Excel-compatible CSV with BOM)
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export (Excel CSV)' }).click();
    const file = await dl;
    const content = await (await file.createReadStream())!.toArray();
    const text = Buffer.concat(content as Buffer[]).toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain('Maria Santos');
    expect(text).toContain(`?g=${CODE}`);

    // manual RSVP for Maria
    await page.getByRole('button', { name: 'Actions for Maria Santos' }).click();
    await page.getByRole('menuitem', { name: 'Record RSVP' }).click();
    await page.getByLabel('Number of guests').fill('2');
    await page.getByRole('button', { name: 'Save RSVP' }).click();
    await expect(page.getByTestId('guest-row').filter({ hasText: 'Maria Santos' })).toContainText(
      'Attending',
    );
    expect(
      sql(
        `select source from public.rsvp_responses r join public.guests g on g.id = r.guest_id where g.name = 'Maria Santos';`,
      ),
    ).toBe('manual');

    // report
    await page.getByRole('button', { name: 'Report' }).click();
    await expect(page.getByTestId('stat-accepted')).toHaveText('2');
    await expect(page.getByTestId('stat-invited')).toHaveText('4');
    await expect(page.getByTestId('stat-rate')).toHaveText('50%');

    // check-in
    await page.goto(`admin/guests/${id}/check-in`);
    await page.getByPlaceholder('Name, guest code or table').fill('maria');
    await expect(page.getByTestId('checkin-row')).toHaveCount(1);
    await expect(page.getByTestId('party-size')).toHaveText('2');
    await page.getByRole('button', { name: 'Check in Maria Santos' }).click();
    await expect(page.getByTestId('checkin-summary')).toContainText('2');
    expect(sql(`select checked_in_count from public.guests where name = 'Maria Santos';`)).toBe('2');
  });

  test('wizard Test RSVP is saved as test data, excluded from stats, and can be cleared', async ({
    page,
  }) => {
    const id = seedRsvpInvitation();
    sql(`update public.invitations set status = 'draft' where id = '${id}';`);
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/invitations/${id}/edit?step=publish`);
    const card = page.getByTestId('test-rsvp-card');
    await card.getByRole('switch', { name: 'Test mode in preview' }).click();
    const frame = page.getByTestId('preview-frame');
    // phone-sized preview: the RSVP form opens as a bottom sheet
    await frame.getByTestId('sticky-bar').getByRole('button', { name: 'RSVP' }).click();
    await frame.getByLabel('Full name').fill('Tester');
    await frame.getByLabel('Joyfully accept').check();
    await frame.getByLabel(/I agree to the privacy notice/).check();
    await frame.getByRole('button', { name: /send rsvp/i }).click();
    await expect(frame.getByTestId('rsvp-confirmation')).toBeVisible();
    await expect(card.getByTestId('test-rsvp-count')).toHaveText('1 test RSVP(s)');
    expect(sql(`select count(*) from public.rsvp_responses where invitation_id = '${id}' and is_test;`)).toBe(
      '1',
    );
    expect(sql(`select count(*) from public.notifications where invitation_id = '${id}';`)).toBe('0');
    await card.getByRole('button', { name: 'Clear test RSVPs' }).click();
    await expect(card.getByTestId('test-rsvp-count')).toHaveText('0 test RSVP(s)');
  });
});
