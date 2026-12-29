import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { removeStorageObjects, sql } from './localSupabase';

/** Removes every e2e-created invitation/template/snippet/media (prefix "e2e-") and RSVP rate-limit state. */
export function cleanupE2eData(): void {
  sql(`
    delete from public.invitations where slug like 'e2e-%' or title like 'E2E %' or title like '% (Copy)' and slug like '%e2e%';
    delete from public.templates where not is_system and (slug like 'e2e-%' or name like 'E2E %');
    delete from public.section_snippets where name like 'E2E %';
    delete from public.rsvp_rate_events;
  `);
  const keys = sql(`
    select coalesce(string_agg(k, ','), '') from (
      select storage_key as k from public.media_files where original_name like 'e2e-%' and storage_key is not null
      union all select variants->'thumb'->>'key' from public.media_files where original_name like 'e2e-%'
      union all select variants->'poster'->>'key' from public.media_files where original_name like 'e2e-%') x
    where k is not null;`);
  sql(`delete from public.media_files where original_name like 'e2e-%' or original_name like '%e2e%';`);
  if (keys) void removeStorageObjects(keys.split(','));
}

/** Fast fixture: inserts a complete invitation directly (local DB, bypasses the UI). */
export function seedInvitation(opts: {
  slug: string;
  title: string;
  status?: 'draft' | 'published' | 'archived';
  startAt?: string;
  timeZone?: string;
  categorySlug?: string;
  celebrant?: string;
  sections?: string[];
}): string {
  const status = opts.status ?? 'draft';
  const sections = opts.sections ?? ['hero', 'welcome', 'countdown', 'event_details', 'footer'];
  const id = sql(`
    insert into public.invitations (slug, title, status, category_id)
    values ('${opts.slug}', '${opts.title.replace(/'/g, "''")}', '${status}',
            ${opts.categorySlug ? `(select id from public.event_categories where slug = '${opts.categorySlug}')` : 'null'})
    returning id;`).split('\n')[0]!;
  sql(`
    insert into public.event_details (invitation_id, celebrant_name, start_at, time_zone, venue_name, address)
    values ('${id}', '${opts.celebrant ?? 'Ava'}', ${opts.startAt ? `'${opts.startAt}'` : `now() + interval '30 days'`},
            '${opts.timeZone ?? 'Asia/Manila'}', 'Garden Pavilion', '123 Rose Street, Makati City');
    insert into public.theme_settings (invitation_id, font_pair_preset, palette, options)
      select '${id}', theme_json->>'fontPairPreset', theme_json->'palette', theme_json->'options'
      from public.templates where slug = 'little-princess';
    insert into public.rsvp_settings (invitation_id) values ('${id}');`);
  if (sections.length) {
    sql(`
    insert into public.invitation_sections (invitation_id, type, title, sort_order, content)
    select '${id}', t, null, ord - 1, '{}'::jsonb
    from unnest(array[${sections.map((s) => `'${s}'`).join(',')}]) with ordinality as x(t, ord);`);
  }
  return id;
}

export async function expectSaved(page: Page): Promise<void> {
  await expect(page.getByTestId('autosave-status')).toHaveAttribute('data-status', 'saved', {
    timeout: 15_000,
  });
}

export function sectionOrder(invitationId: string): string[] {
  return sql(
    `select string_agg(type, ',' order by sort_order) from public.invitation_sections where invitation_id = '${invitationId}';`,
  ).split(',');
}

export function invitationIdBySlug(slug: string): string {
  return sql(`select id from public.invitations where slug = '${slug}';`);
}

/** A fresh, signed-out browser context (a guest) that keeps the project's device + baseURL. */
export async function guestContext(browser: Browser, extra: BrowserContextOptions = {}) {
  const { baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use;
  return browser.newContext({
    baseURL: baseURL ?? 'http://127.0.0.1:5173/invitation-platform/',
    ...(viewport ? { viewport } : {}),
    ...(userAgent ? { userAgent } : {}),
    ...(deviceScaleFactor ? { deviceScaleFactor } : {}),
    ...(isMobile !== undefined ? { isMobile } : {}),
    ...(hasTouch !== undefined ? { hasTouch } : {}),
    ...extra,
  });
}
