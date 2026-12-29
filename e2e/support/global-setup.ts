import { recreateUser, sql } from './localSupabase';

export const ADMIN = { email: 'e2e-admin@local.test', password: 'E2eLocalOnly-2026' };
export const VIEWER = { email: 'e2e-viewer@local.test', password: 'E2eLocalOnly-2026' };

/** Fresh, local-only test accounts and no leftover e2e categories. */
export default async function globalSetup(): Promise<void> {
  sql(`delete from public.event_categories where slug like 'e2e-%';`);
  await recreateUser(ADMIN.email, ADMIN.password, 'admin');
  await recreateUser(VIEWER.email, VIEWER.password, 'viewer');
}
