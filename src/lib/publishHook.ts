/**
 * ---------------------------------------------------------------------------
 * M7 HOOK - static site rebuild on publish.
 * ---------------------------------------------------------------------------
 * GitHub Pages cannot render link-preview (Open Graph) tags for a SPA, so in
 * M7 publishing will call a Supabase Edge Function that sends a
 * `repository_dispatch` (type "publish") to GitHub Actions, which pre-renders
 * /invite/<slug>/index.html with the right title/description/image.
 *
 * Until M7 this is intentionally a no-op: the invitation is already live for
 * guests through the SPA route /invite/<slug> as soon as it is published.
 */
export interface RebuildResult {
  requested: boolean;
  reason: string;
}

export async function requestSiteRebuild(_slug: string): Promise<RebuildResult> {
  return {
    requested: false,
    reason: 'Link-preview pre-rendering arrives in M7. The invitation page itself is live now.',
  };
}
