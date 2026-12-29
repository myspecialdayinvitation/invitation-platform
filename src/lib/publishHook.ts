/**
 * Link-preview refresh after publish / unpublish / important edits.
 *
 * GitHub Pages serves static files only, so link previews (Open Graph tags
 * for Messenger, Facebook, Viber, WhatsApp) are pre-rendered by the deploy
 * workflow into /invite/<slug>/index.html. The workflow runs on every push,
 * on a schedule (about every 30 minutes) and - when the optional secret
 * GITHUB_DISPATCH_TOKEN is configured in Supabase - immediately, via the
 * `trigger-publish` Edge Function (admin only, debounced to one dispatch per
 * 2 minutes). Nothing here pretends a rebuild happened when it did not.
 */
import { requireSupabase } from '@/lib/supabase';

export const SCHEDULED_REFRESH_TEXT = 'Link previews refresh automatically within about 30 minutes.';
export const GITHUB_REPO = 'myspecialdayinvitation/invitation-platform';

export type RebuildReason = 'publish' | 'unpublish' | 'update' | 'archive' | 'trash' | 'restore' | 'manual';

export interface RebuildResult {
  requested: boolean;
  /** null = the function could not be reached */
  configured: boolean | null;
  debounced?: boolean;
  reason: string;
}

export async function requestSiteRebuild(
  slug: string,
  reason: RebuildReason = 'publish',
): Promise<RebuildResult> {
  try {
    const { data, error } = await requireSupabase().functions.invoke('trigger-publish', {
      body: { action: 'dispatch', slug, reason },
    });
    if (error) throw error;
    const d = (data ?? {}) as Record<string, unknown>;
    if (d.configured === false) {
      return { requested: false, configured: false, reason: SCHEDULED_REFRESH_TEXT };
    }
    if (d.dispatched === true) {
      return {
        requested: true,
        configured: true,
        reason: 'Link preview is being refreshed now (usually 1–3 minutes).',
      };
    }
    if (d.debounced === true) {
      return {
        requested: false,
        configured: true,
        debounced: true,
        reason: 'A link-preview refresh was started moments ago; it will include this change.',
      };
    }
    return { requested: false, configured: true, reason: SCHEDULED_REFRESH_TEXT };
  } catch {
    return { requested: false, configured: null, reason: SCHEDULED_REFRESH_TEXT };
  }
}

export interface RebuildStatus {
  configured: boolean;
  last_dispatch_at: string | null;
}

export async function fetchRebuildStatus(): Promise<RebuildStatus | null> {
  try {
    const { data, error } = await requireSupabase().functions.invoke('trigger-publish', {
      body: { action: 'status' },
    });
    if (error) throw error;
    const d = (data ?? {}) as Record<string, unknown>;
    return { configured: d.configured === true, last_dispatch_at: (d.last_dispatch_at as string) ?? null };
  } catch {
    return null;
  }
}

export interface SiteBuild {
  status: string;
  conclusion: string | null;
  event: string;
  updated_at: string;
  html_url: string;
}

/** Latest deploy workflow run - public repository, so no token is needed (60 requests/hour/IP). */
export async function fetchLastSiteBuild(fetchImpl: typeof fetch = fetch): Promise<SiteBuild | null> {
  try {
    const res = await fetchImpl(
      `https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/deploy.yml/runs?per_page=1&branch=main`,
      { headers: { Accept: 'application/vnd.github+json' } },
    );
    if (!res.ok) return null;
    const j = (await res.json()) as { workflow_runs?: SiteBuild[] };
    const r = j.workflow_runs?.[0];
    return r
      ? {
          status: r.status,
          conclusion: r.conclusion,
          event: r.event,
          updated_at: r.updated_at,
          html_url: r.html_url,
        }
      : null;
  } catch {
    return null;
  }
}

/**
 * Whether the deployed site already has a pre-rendered preview page for
 * `slug`. Only meaningful on the deployed site (the dev server answers every
 * path with the SPA shell, which has no per-invitation tags).
 */
export async function hasPreviewPage(slug: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(`${import.meta.env.BASE_URL}invite/${slug}/index.html`, {
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const html = await res.text();
    return html.includes(`/invite/${slug}/"`) && html.includes('property="og:title"');
  } catch {
    return false;
  }
}
