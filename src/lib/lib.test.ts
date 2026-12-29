import { describe, expect, it } from 'vitest';
import { formatBytes, pluralize, relativeTime, slugify } from './utils';
import { toAppError } from './errors';
import { parseAuthRedirect } from './supabase';
import { parseEnv } from './env';
import { DashboardStatsSchema } from './api/dashboard';

describe('slugify', () => {
  it('creates url-safe slugs', () => {
    expect(slugify('  Débutante Ball & Party! ')).toBe('debutante-ball-and-party');
    expect(slugify('---')).toBe('');
    expect(slugify('a'.repeat(100))).toHaveLength(80);
  });
});

describe('formatting helpers', () => {
  it('formats bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB');
    expect(formatBytes(-1)).toBe('—');
  });
  it('pluralizes', () => {
    expect(pluralize(1, 'guest')).toBe('1 guest');
    expect(pluralize(2, 'category', 'categories')).toBe('2 categories');
  });
  it('formats relative time', () => {
    const now = new Date('2026-01-01T12:00:00Z');
    expect(relativeTime('2026-01-01T11:59:50Z', now)).toBe('just now');
    expect(relativeTime('2026-01-01T10:00:00Z', now)).toBe('2 hours ago');
  });
});

describe('toAppError', () => {
  it('maps postgres and auth errors to friendly messages', () => {
    expect(
      toAppError({
        code: '23505',
        message: 'duplicate key value violates unique constraint "event_categories_slug_key"',
      }).message,
    ).toMatch(/slug is already taken/);
    expect(toAppError({ code: '23503', message: 'fk' }).message).toMatch(/still in use/);
    expect(toAppError({ code: '42501', message: 'x' }).message).toMatch(/permission/);
    expect(toAppError({ code: 'invalid_credentials', message: 'Invalid login credentials' }).message).toBe(
      'Incorrect email or password.',
    );
    expect(
      toAppError({ hint: 'SYSTEM_CATEGORY_PROTECTED', message: 'System categories cannot be deleted' })
        .message,
    ).toBe('System categories cannot be deleted');
    expect(toAppError(new TypeError('Failed to fetch')).code).toBe('network');
    expect(toAppError(null).message).toMatch(/Something went wrong/);
  });
});

describe('parseAuthRedirect', () => {
  it('reads invite/recovery types from the hash', () => {
    expect(parseAuthRedirect('#access_token=abc&type=invite', '')).toEqual({ type: 'invite', error: null });
    expect(parseAuthRedirect('#access_token=abc&type=recovery', '')).toEqual({
      type: 'recovery',
      error: null,
    });
  });
  it('reads errors from the hash or query', () => {
    expect(
      parseAuthRedirect(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
        '',
      ).error,
    ).toBe('Email link is invalid or has expired');
    expect(parseAuthRedirect('', '?error=access_denied').error).toBe('access_denied');
    expect(parseAuthRedirect('', '')).toEqual({ type: null, error: null });
  });
});

describe('parseEnv', () => {
  it('requires a URL and anon key', () => {
    expect(
      parseEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' })
        .ok,
    ).toBe(true);
    const bad = parseEnv({ VITE_SUPABASE_URL: 'nope' });
    expect(bad.ok).toBe(false);
  });
});

describe('DashboardStatsSchema', () => {
  it('accepts the dashboard_stats() payload and coerces bigint strings', () => {
    const payload = {
      invitations_total: 3,
      invitations_published: 1,
      invitations_draft: 1,
      invitations_archived: 1,
      invitations_trashed: 0,
      upcoming_events: 2,
      guests_total: 10,
      guests_checked_in: 0,
      guests_pending: 4,
      rsvp_total: 6,
      rsvp_accepted: 4,
      rsvp_declined: 1,
      rsvp_maybe: 1,
      attendees_confirmed: 9,
      media_files: 0,
      media_bytes: '1048576',
      notifications_unread: 0,
      categories_total: 24,
      templates_total: 14,
      generated_at: '2026-01-01T00:00:00Z',
    };
    const parsed = DashboardStatsSchema.parse(payload);
    expect(parsed.media_bytes).toBe(1048576);
    expect(() => DashboardStatsSchema.parse({ ...payload, guests_total: -1 })).toThrow();
  });
});
