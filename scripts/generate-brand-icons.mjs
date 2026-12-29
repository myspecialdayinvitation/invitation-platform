/**
 * Renders the brand app icons (PNG) from the canonical SVG logo mark
 * (public/brand/mark.svg) with headless Chromium:
 *
 *   public/icons/apple-touch-icon.png   180x180  (iOS home screen, opaque)
 *   public/icons/icon-192.png / -512    "any" icons for the web manifest
 *   public/icons/maskable-192.png / -512  Android adaptive icons (safe zone)
 *
 * Usage:  node scripts/generate-brand-icons.mjs
 * Re-run after changing public/brand/mark.svg and commit the PNGs.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const OUT = 'public/icons';
const CANVAS = '#FBF8F5';
mkdirSync(OUT, { recursive: true });
const mark = readFileSync('public/brand/mark.svg', 'utf8');
const dataUrl = `data:image/svg+xml;base64,${Buffer.from(mark).toString('base64')}`;

/** `scale` = share of the icon the mark occupies (maskable icons keep it inside the 80% safe zone). */
const ICONS = [
  { file: 'apple-touch-icon.png', size: 180, scale: 0.78, radius: 0 },
  { file: 'icon-192.png', size: 192, scale: 0.8, radius: 0.22 },
  { file: 'icon-512.png', size: 512, scale: 0.8, radius: 0.22 },
  { file: 'maskable-192.png', size: 192, scale: 0.62, radius: 0 },
  { file: 'maskable-512.png', size: 512, scale: 0.62, radius: 0 },
];

const browser = await chromium.launch();
for (const icon of ICONS) {
  const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
  const m = Math.round(icon.size * icon.scale);
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">
      <div style="width:${icon.size}px;height:${icon.size}px;display:grid;place-items:center;
        background:${CANVAS};border-radius:${Math.round(icon.size * icon.radius)}px">
        <img src="${dataUrl}" width="${m}" height="${m}" alt="">
      </div></body></html>`,
  );
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.screenshot({ path: `${OUT}/${icon.file}`, omitBackground: true });
  await page.close();
  console.log(`${OUT}/${icon.file}`);
}
await browser.close();
