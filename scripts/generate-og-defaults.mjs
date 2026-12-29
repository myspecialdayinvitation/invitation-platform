/**
 * Generates the default link-preview images (1200x630 JPEG) in public/og/:
 * one per template ornament (og/<ornament>.jpg) plus og/default.jpg.
 * They are used when an invitation has no cover/hero photo, and for private
 * invitations (generic, no names).
 *
 * Run with the dev server up (it serves the TypeScript catalog to the browser):
 *   npx vite --port 5173 &   then   node scripts/generate-og-defaults.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.DEV_URL ?? 'http://127.0.0.1:5173/invitation-platform/';
const OUT = 'public/og';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(BASE);
const templates = await page.evaluate(async (base) => {
  const cat = await import(`${base}src/lib/catalog/templates.ts`);
  const theme = await import(`${base}src/features/theme/model.ts`);
  return cat.SYSTEM_TEMPLATES.map((t) => {
    const th = theme.themeFromTemplate(t.theme);
    const fonts = theme.resolveFonts(th);
    return {
      slug: t.slug,
      name: t.name,
      ornament: t.theme.options.ornament,
      palette: th.palette,
      heading: fonts.heading,
      body: fonts.body,
      stylesheets: fonts.stylesheets,
    };
  });
}, new URL(BASE).pathname);

function card(t, generic = false) {
  const p = t.palette;
  return `<!doctype html><html><head><meta charset="utf-8">
  ${t.stylesheets.map((h) => `<link rel="stylesheet" href="${h}">`).join('')}
  <style>
    *{box-sizing:border-box;margin:0}
    body{width:1200px;height:630px;display:grid;place-items:center;
      background:radial-gradient(circle at 20% 15%, ${p.secondary} 0, transparent 45%),
                 radial-gradient(circle at 85% 90%, ${p.accent}33 0, transparent 40%), ${p.background};
      font-family:${t.body};color:${p.text}}
    .card{width:1040px;height:500px;border-radius:28px;background:${p.surface};
      box-shadow:0 30px 80px ${p.primary}22;display:grid;place-items:center;position:relative;
      border:1px solid ${p.primary}22}
    .card::before{content:"";position:absolute;inset:18px;border:1.5px solid ${p.accent};border-radius:18px;opacity:.7}
    .inner{text-align:center;position:relative}
    .kicker{letter-spacing:.42em;text-transform:uppercase;font-size:22px;color:${p.muted}}
    h1{font-family:${t.heading};font-weight:500;font-size:112px;line-height:1.05;color:${p.primary};margin:22px 0}
    .rule{display:flex;align-items:center;gap:18px;justify-content:center;color:${p.accent};font-size:26px}
    .rule span{display:block;width:120px;height:1.5px;background:${p.accent}}
    .sub{margin-top:22px;font-size:26px;color:${p.muted}}
  </style></head><body><div class="card"><div class="inner">
    <p class="kicker">${generic ? 'A personal invitation' : 'Save the date'}</p>
    <h1>You're invited</h1>
    <div class="rule"><span></span>✦<span></span></div>
    <p class="sub">Tap to open the invitation &amp; RSVP</p>
  </div></div></body></html>`;
}

const seen = new Set();
for (const t of templates) {
  if (seen.has(t.ornament)) continue;
  seen.add(t.ornament);
  await page.setContent(card(t), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/${t.ornament}.jpg`, type: 'jpeg', quality: 86 });
  console.log(`og/${t.ornament}.jpg  (${t.name})`);
}
const base = templates.find((t) => t.slug === 'minimalist-elegance') ?? templates[0];
await page.setContent(card(base, true), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${OUT}/default.jpg`, type: 'jpeg', quality: 86 });
console.log('og/default.jpg');
await browser.close();
