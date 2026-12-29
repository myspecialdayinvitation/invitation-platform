/**
 * Build step (GitHub Actions, after `vite build`): writes a static copy of the
 * SPA shell for every PUBLISHED + PUBLIC invitation at
 *   dist/invite/<slug>/index.html
 * with per-invitation <title>, description, Open Graph and Twitter tags, so
 * Messenger / Facebook / Viber / WhatsApp show a proper link preview.
 *
 * Reads with the public anon key only (Row Level Security returns public,
 * published, non-deleted invitations; private invitations are never
 * readable anonymously and get the generic preview from 404.html).
 *
 * Usage: VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... node scripts/prerender-invitations.ts [distDir]
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildOgMeta,
  genericOgMeta,
  pickShareImage,
  renderOgHtml,
  siteUrl,
} from '../src/features/sharing/og.ts';

const dist = process.argv[2] ?? 'dist';
const url = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
const key = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

interface Row {
  slug: string;
  title: string;
  visibility: string;
  event_details: Record<string, string | null> | null;
  theme_settings: { options?: { ornament?: string } | null } | null;
  invitation_sections: { type: string; is_visible: boolean; sort_order: number; content: unknown }[];
}

async function fetchInvitations(): Promise<Row[]> {
  const select =
    'slug,title,visibility,' +
    'event_details(celebrant_name,couple_name_1,couple_name_2,event_label,start_at,end_at,time_zone,venue_name,address),' +
    'theme_settings(options),invitation_sections(type,is_visible,sort_order,content)';
  const q = new URLSearchParams({
    select,
    status: 'eq.published',
    visibility: 'eq.public',
    deleted_at: 'is.null',
    'invitation_sections.type': 'in.(cover,hero)',
    order: 'slug.asc',
    limit: '2000',
  });
  const res = await fetch(`${url}/rest/v1/invitations?${q.toString()}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Supabase responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as Row[];
}

async function main(): Promise<void> {
  const shellPath = join(dist, 'index.html');
  if (!existsSync(shellPath)) throw new Error(`${shellPath} not found - run vite build first`);
  const shell = readFileSync(shellPath, 'utf8');

  // 404.html: generic preview for private / unknown invitation links.
  const notFound = join(dist, '404.html');
  if (existsSync(notFound)) {
    const html = readFileSync(notFound, 'utf8');
    if (html.includes('<!-- seo:start -->'))
      writeFileSync(notFound, renderOgHtml(html, genericOgMeta(siteUrl())));
  }

  if (!url || !key) {
    console.log(
      '::warning::VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing - skipping link-preview pages',
    );
    return;
  }
  let rows: Row[];
  try {
    rows = await fetchInvitations();
  } catch (e) {
    // Never block a deploy because the database is unreachable; previews
    // fall back to the generic tags and the next scheduled build retries.
    console.log(`::warning::Could not load invitations for link previews: ${String(e)}`);
    return;
  }
  let written = 0;
  for (const r of rows) {
    if (!SLUG.test(r.slug) || r.slug.length > 100 || r.visibility !== 'public') continue;
    const meta = buildOgMeta({
      slug: r.slug,
      title: r.title,
      event: r.event_details,
      image: pickShareImage(r.invitation_sections ?? []),
      ornament: r.theme_settings?.options?.ornament ?? null,
    });
    const dir = join(dist, 'invite', r.slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), renderOgHtml(shell, meta));
    written++;
  }
  writeFileSync(
    join(dist, 'link-previews.json'),
    JSON.stringify({ generated_at: new Date().toISOString(), count: written }, null, 2),
  );
  console.log(`Link-preview pages written: ${written}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
