import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { localSupabaseEnv, sql } from './support/localSupabase';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';

const SHOT_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bf94030f-89b6-4c53-b1a9-ce8354d6e2e0/redesign_shots';

test.describe('private client RSVP link + PIN', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('admin creates PIN-protected link, client unlocks, adds Messenger RSVP, exports CSV, and admin revokes', async ({
    browser,
    page,
  }) => {
    const id = seedInvitation({
      slug: 'e2e-client-share',
      title: "Amara's 1st Birthday",
      status: 'published',
      sections: ['cover', 'hero', 'event_details', 'rsvp', 'footer'],
    });
    sql(`
      insert into public.guests (invitation_id, name, code, allowed_seats, group_name, table_name)
      values
        ('${id}', 'Tita Maria', 'CLIENT01', 2, 'Family', '2'),
        ('${id}', 'Tito Jun', 'CLIENT02', 3, 'Family', '2');
      insert into public.rsvp_responses (invitation_id, guest_id, respondent_name, attendance, attendee_count, message, source, is_test)
      select '${id}', id, 'Tita Maria', 'accept', 2, 'Can''t wait to celebrate baby Amara!', 'guest', false
      from public.guests where code = 'CLIENT01';
    `);

    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/guests/${id}`);
    await page.getByTestId('open-client-share').click();
    await expect(page.getByTestId('client-share-dialog')).toBeVisible();
    await page.getByLabel(/Access PIN/i).fill('4821');
    await page.getByTestId('client-share-save').click();
    await expect(page.getByTestId('client-share-active')).toBeVisible();
    await expect(page.getByTestId('client-share-plain-pin')).toContainText('4821');

    const fullUrl = await page.getByTestId('client-share-url').inputValue();
    const token = fullUrl.split('/client/')[1] ?? '';
    expect(token).toMatch(/^[a-f0-9]{36}$/);

    // Verify RLS: anonymous REST cannot read client_rsvp_shares directly.
    const { API_URL, ANON_KEY } = localSupabaseEnv();
    const anonRes = await fetch(`${API_URL}/rest/v1/client_rsvp_shares?select=*`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    });
    const anonBody = await anonRes.text();
    expect(anonRes.status === 401 || anonRes.status === 403 || anonBody === '[]').toBe(true);

    // Client opens the private link in a fresh unauthenticated browser context.
    const ctx = await guestContext(browser);
    const client = await ctx.newPage();
    await client.setViewportSize({ width: 1280, height: 900 });
    await client.goto(`client/${token}`);
    await expect(client.getByTestId('client-pin-form')).toBeVisible();
    await expect(client.getByTestId('client-pin-form')).toContainText("Amara's 1st Birthday");
    // No guest names leak before unlocking.
    await expect(client.getByTestId('client-pin-form')).not.toContainText('Tita Maria');

    // Wrong PIN is rejected.
    await client.getByLabel('Enter event PIN').fill('0000');
    await client.getByTestId('client-unlock-btn').click();
    await expect(client.getByText(/Incorrect PIN/i)).toBeVisible();

    // Correct PIN unlocks live stats and guest list.
    await client.getByLabel('Enter event PIN').fill('4821');
    await client.getByTestId('client-unlock-btn').click();
    await expect(client.getByTestId('client-rsvp-dashboard')).toBeVisible();
    await expect(client.getByTestId('client-stat-headcount')).toHaveText('2');
    await expect(client.getByTestId('client-rsvp-list')).toContainText('Tita Maria');
    await expect(client.getByTestId('client-rsvp-list')).toContainText('Tito Jun');

    // Client logs a Messenger RSVP -> headcount updates live from 2 to 4.
    await client.getByTestId('client-add-rsvp').click();
    await client.getByLabel('Guest name').fill('Tita Lorna');
    await client.getByLabel('Number of guests').fill('2');
    await client.getByLabel(/Message \/ note/i).fill('Confirmed via Messenger');
    await client.getByTestId('client-manual-save').click();
    await expect(client.getByTestId('client-stat-headcount')).toHaveText('4');
    await expect(client.getByTestId('client-rsvp-list')).toContainText('Tita Lorna');
    await expect(client.getByTestId('client-rsvp-list')).toContainText('Messenger / manual');

    await client.waitForTimeout(300);
    await client.screenshot({ path: `${SHOT_DIR}/client-rsvp-view.png`, fullPage: true });

    // Export Excel CSV includes BOM and newly added Messenger RSVP.
    const dl = client.waitForEvent('download');
    await client.getByTestId('client-export-csv').click();
    const file = await dl;
    const chunks = await (await file.createReadStream())!.toArray();
    const text = Buffer.concat(chunks as Buffer[]).toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain('Tita Lorna');
    expect(text).toContain('Tita Maria');

    // Admin revokes access -> client link immediately stops working.
    await page.getByRole('button', { name: 'Revoke access' }).click();
    await page.getByRole('button', { name: 'Revoke link' }).click();
    await expect(page.getByTestId('client-share-status')).toHaveText('Not created yet');

    await client.reload();
    await expect(client.getByTestId('client-link-invalid')).toBeVisible();
    await ctx.close();
  });
});
