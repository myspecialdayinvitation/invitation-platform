/**
 * Generates the default link-preview images (1200x630 JPEG) in public/og/:
 * one per template ornament (og/<ornament>.jpg) plus og/default.jpg.
 * They are used when an invitation has no cover/hero photo, and for private
 * invitations (generic, no names).
 *
 * og/default.jpg carries the My Special Day brand (logo mark from
 * public/brand/mark.svg, Google Sans, plum/blush/gold - see docs/brand.md).
 *
 * Run with the dev server up (it serves the TypeScript catalog to the browser):
 *   npx vite --port 5173 &   then   node scripts/generate-og-defaults.mjs
 * Only the branded default (no dev server needed):
 *   node scripts/generate-og-defaults.mjs --default-only
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const BASE = process.env.DEV_URL ?? 'http://127.0.0.1:5173/invitation-platform/';
const OUT = 'public/og';
mkdirSync(OUT, { recursive: true });

const DEFAULT_ONLY = process.argv.includes('--default-only');

/** Branded generic preview (private invitations, or no cover photo and no template image). */
function brandCard() {
  const mark = readFileSync('public/brand/mark.svg', 'utf8');
  const src = `data:image/svg+xml;base64,${Buffer.from(mark).toString('base64')}`;
  return `<!doctype html><html><head><meta charset="utf-8">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap">
  <style>
    *{box-sizing:border-box;margin:0}
    body{width:1200px;height:630px;background:#FBF8F5;font-family:'Google Sans',system-ui,sans-serif;
      color:#2A2027;display:flex;align-items:center;justify-content:center}
    .card{width:1080px;height:510px;border-radius:28px;background:#fff;border:2px solid #EBE4DD;
      display:flex;align-items:center;gap:64px;padding:0 88px;position:relative}
    .card::after{content:"";position:absolute;left:0;right:0;bottom:0;height:14px;background:#F3C6D3;
      border-radius:0 0 26px 26px}
    img{width:300px;height:300px;flex:none}
    .kicker{font-size:26px;font-weight:500;color:#8A6A24;letter-spacing:.02em}
    h1{font-size:104px;line-height:1.02;font-weight:500;color:#5B2A4E;margin:14px 0 22px;letter-spacing:-.02em}
    .sub{font-size:30px;color:#6C6068}
    .brand{position:absolute;right:56px;top:44px;font-size:24px;font-weight:500;color:#5B2A4E}
  </style></head><body><div class="card">
    <img src="${src}" alt="">
    <div><p class="kicker">A personal invitation</p><h1>You're invited</h1>
    <p class="sub">Tap to open the invitation &amp; RSVP</p></div>
    <p class="brand">My Special Day</p>
  </div></body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
if (DEFAULT_ONLY) {
  await page.setContent(brandCard(), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/default.jpg`, type: 'jpeg', quality: 88 });
  console.log('og/default.jpg');
  await browser.close();
  process.exit(0);
}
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
await page.setContent(brandCard(), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${OUT}/default.jpg`, type: 'jpeg', quality: 88 });
console.log('og/default.jpg');
await browser.close();
