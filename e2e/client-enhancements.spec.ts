import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './support/auth';
import { ADMIN } from './support/global-setup';
import { sql } from './support/localSupabase';
import { cleanupE2eData, guestContext, seedInvitation } from './support/invitations';

const SHOT_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bf94030f-89b6-4c53-b1a9-ce8354d6e2e0/redesign_shots';

test.describe('client-perspective enhancements', () => {
  test.beforeEach(() => cleanupE2eData());
  test.afterAll(() => cleanupE2eData());

  test('dashboard shows quick View live / Copy link, days-away chip, and confirmed headcount', async ({
    page,
  }) => {
    const id = seedInvitation({
      slug: 'e2e-client-dash',
      title: "Amara's 1st Birthday",
      status: 'published',
      sections: ['cover', 'hero', 'welcome', 'event_details', 'footer'],
    });
    sql(
      `insert into public.guests (invitation_id, name, code, allowed_seats) values ('${id}', 'Tita Maria', 'TITA1234', 3);`,
    );
    sql(
      `insert into public.rsvp_responses (invitation_id, guest_id, respondent_name, attendance, attendee_count, source, is_test)
       select '${id}', id, 'Tita Maria', 'accept', 3, 'guest', false from public.guests where code = 'TITA1234';`,
    );

    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    const card = page.locator('[data-testid="home-event-card"][data-slug="e2e-client-dash"]');
    await expect(card).toBeVisible();
    await expect(card.getByRole('link', { name: /View live Amara/i })).toBeVisible();
    await expect(card.getByRole('button', { name: /Copy link for Amara/i })).toBeVisible();
    await expect(card).toContainText(/In \d+ days|Today|Tomorrow/);
    await expect(page.getByTestId('stat-replies')).toContainText('attending');
  });

  test('Page 2 margin clouds, framed countdown, enriched celebrant, collage gallery + video, and Messenger RSVP', async ({
    browser,
    page,
  }) => {
    const id = seedInvitation({
      slug: 'e2e-client-invite',
      title: "Amara's 1st Birthday",
      status: 'published',
      sections: ['cover', 'hero', 'countdown', 'celebrant', 'gallery', 'event_details', 'rsvp', 'music', 'footer'],
    });

    // Enable scattered clouds on Page 2, enrich Celebrant, populate framed Collage + video, enable Messenger RSVP.
    sql(`
      update public.theme_settings
      set options = coalesce(options, '{}'::jsonb) || '{"pageDecor":"clouds","milestoneBadge":"one-crown","cardAccents":["bunting","floral-garland"]}'::jsonb
      where invitation_id = '${id}';

      update public.invitation_sections
      set content = '{"people":[{"name":"Amara Celeste","role":"Birthday Girl","nickname":"Our Little Princess","milestone":"Turning 1!","bio":"One whole year of giggles, tiny footsteps and bedtime lullabies.","favorites":"Strawberries, Music, Peek-a-boo, Bubbles","funFact":"She claps every time someone sings Happy Birthday!"}]}'::jsonb
      where invitation_id = '${id}' and type = 'celebrant';

      update public.invitation_sections
      set content = '{"layout":"collage","images":[{"url":"https://images.unsplash.com/photo-1519689680058-324335c77eba?w=800","alt":"First smile"},{"url":"https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?w=800","alt":"Playtime"},{"url":"https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=800","alt":"Little hands"},{"url":"https://images.unsplash.com/photo-1522771930-78848d9293e8?w=800","alt":"Sweet nap"},{"url":"https://images.unsplash.com/photo-1544126592-807ade215a0b?w=800","alt":"Happy giggles"},{"url":"https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=800","alt":"One month"},{"url":"https://images.unsplash.com/photo-1476703993599-0035a21b17a9?w=800","alt":"Family love"}],"videos":[{"url":"https://example.com/amara-first-year.mp4","title":"Amara''s First Year Highlights","urlMeta":{"kind":"video","poster":"https://images.unsplash.com/photo-1519689680058-324335c77eba?w=1000"}}]}'::jsonb
      where invitation_id = '${id}' and type = 'gallery';

      update public.invitation_sections
      set content = '{"intro":"Please let us know if you can join Amara''s celebration.","messengerEnabled":true,"messengerHandle":"anna.santos","messengerNote":"Prefer Facebook Messenger? Tap below to send us your confirmation directly."}'::jsonb
      where invitation_id = '${id}' and type = 'rsvp';
    `);

    const ctx = await guestContext(browser);
    const guest = await ctx.newPage();
    await guest.setViewportSize({ width: 1280, height: 900 });
    await guest.goto('invite/e2e-client-invite');

    // Open the envelope
    await guest.getByTestId('open-invitation').click();
    await expect(guest.getByTestId('page-margin-decor')).toHaveAttribute('data-decor', 'clouds');
    await expect(guest.getByTestId('countdown-frame')).toBeVisible();

    const celebrant = guest.getByTestId('celebrant-card');
    await expect(celebrant).toContainText('Turning 1!');
    await expect(celebrant).toContainText('Our Little Princess');
    await expect(celebrant).toContainText('Strawberries');
    await expect(celebrant).toContainText('claps every time');

    // Capture Page 2 showcase screenshot (margin clouds + framed countdown + enriched Celebrant)
    await guest.getByTestId('countdown-frame').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await guest.evaluate(() => window.scrollBy(0, -32));
    await guest.waitForTimeout(400);
    await guest.screenshot({ path: `${SHOT_DIR}/page2-clouds-countdown-celebrant.png` });

    // Framed collage + embedded video (no autoplay, auto-pauses music on play)
    const collage = guest.getByTestId('gallery-collage');
    await collage.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await guest.evaluate(() => window.scrollBy(0, -24));
    await expect(collage).toBeVisible();
    const vid = collage.locator('video[aria-label="Amara\'s First Year Highlights"]');
    await expect(vid).toBeVisible();
    await expect(vid).not.toHaveAttribute('autoplay');
    await expect(collage.locator('iframe')).toHaveCount(0);
    const musicBtn = guest.locator('.inv-music-btn');
    await expect(musicBtn).toHaveAttribute('aria-pressed', 'true');
    await vid.dispatchEvent('play');
    await expect(musicBtn).toHaveAttribute('aria-pressed', 'false');
    await guest.waitForTimeout(400);
    await guest.screenshot({ path: `${SHOT_DIR}/gallery-framed-collage.png` });

    // Copy address button + Messenger RSVP option
    await expect(guest.getByRole('button', { name: /Copy address/i })).toBeVisible();
    const messengerBtn = guest.getByTestId('rsvp-messenger-btn');
    await messengerBtn.scrollIntoViewIfNeeded();
    await expect(messengerBtn).toBeVisible();
    await guest.waitForTimeout(300);
    await guest.screenshot({ path: `${SHOT_DIR}/rsvp-messenger-option.png` });

    await ctx.close();

    // Verify Step 5 Messenger RSVP settings card in the wizard
    await loginAsAdmin(page, ADMIN.email, ADMIN.password);
    await page.goto(`admin/invitations/${id}/edit?step=rsvp`);
    await expect(page.getByTestId('rsvp-messenger-card')).toBeVisible();
    await expect(page.getByLabel('Messenger username or link')).toHaveValue('anna.santos');
  });
});
