import { useEffect, type CSSProperties } from 'react';
import { isScriptFamily, resolveFonts, themeStationery, type ThemeSettings } from '@/features/theme/model';
import { alpha, ensureContrast, isDark, mix, onColor } from './helpers';
import { backgroundCss } from './textures';
import { linerBackground } from './stationery/patterns';

/** Brand/UI face for the event page chrome (RSVP, details, buttons). */
export const UI_FONT =
  "'Google Sans', 'Google Sans Text', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
export const UI_FONT_STYLESHEET =
  'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap';

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------
export function useFontStylesheets(urls: string[]) {
  const key = urls.join('|');
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const existing = new Set(
      [...document.head.querySelectorAll<HTMLLinkElement>('link[data-inv-font]')].map((l) =>
        l.getAttribute('href'),
      ),
    );
    if (!document.head.querySelector('link[data-inv-preconnect]')) {
      for (const href of ['https://fonts.googleapis.com', 'https://fonts.gstatic.com']) {
        const pc = document.createElement('link');
        pc.rel = 'preconnect';
        pc.href = href;
        if (href.includes('gstatic')) pc.crossOrigin = 'anonymous';
        pc.setAttribute('data-inv-preconnect', '');
        document.head.appendChild(pc);
      }
    }
    for (const href of key.split('|').filter(Boolean)) {
      if (existing.has(href)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.setAttribute('data-inv-font', '');
      document.head.appendChild(link);
    }
  }, [key]);
}

// ---------------------------------------------------------------------------
// Theme -> CSS custom properties
// ---------------------------------------------------------------------------
export function themeVars(
  theme: ThemeSettings,
  layout: 'classic' | 'stationery' = 'classic',
): { style: CSSProperties; script: boolean; dark: boolean } {
  const p = theme.palette;
  const fonts = resolveFonts(theme);
  const adv = theme.advanced_typography ?? {};
  const headingFamily = adv.headingFamily ?? fonts.preset.heading.family;
  const script = isScriptFamily(headingFamily);
  const dark = isDark(p.background);
  const onPrimary = onColor(p.primary);
  const btnBg = ensureContrast(p.primary, onPrimary, 4.5);
  const heading = ensureContrast(p.primary, p.surface, 3);
  const text = ensureContrast(p.text, p.surface, 7);
  const muted = ensureContrast(p.muted, p.surface, 4.5);
  const mutedOnBg = ensureContrast(p.muted, p.background, 4.5);
  const link = ensureContrast(p.primary, p.surface, 4.5);
  const vars: Record<string, string | number> = {
    '--inv-bg': p.background,
    '--inv-surface': p.surface,
    '--inv-primary': p.primary,
    '--inv-secondary': p.secondary,
    '--inv-accent': p.accent,
    '--inv-text': text,
    '--inv-muted': muted,
    '--inv-muted-bg': mutedOnBg,
    '--inv-heading': heading,
    '--inv-link': link,
    '--inv-on-primary': onPrimary,
    '--inv-btn-bg': btnBg,
    '--inv-btn-bg-2': mix(btnBg, onPrimary === '#FFFFFF' ? '#FFFFFF' : '#000000', 0.18),
    '--inv-primary-soft': mix(p.primary, p.surface, 0.9),
    '--inv-primary-tint': mix(p.primary, p.surface, 0.75),
    '--inv-accent-soft': mix(p.accent, p.surface, 0.5),
    '--inv-accent-faint': alpha(p.accent, 0.35),
    '--inv-line': alpha(text, dark ? 0.2 : 0.13),
    '--inv-glass': alpha(p.surface, dark ? 0.7 : 0.82),
    '--inv-shadow-c': dark ? 'rgba(0,0,0,.4)' : alpha(p.primary, 0.14),
    '--inv-font-h': fonts.heading,
    '--inv-font-b': fonts.body,
    '--inv-h-weight': script ? 400 : fonts.headingWeight,
    '--inv-h-scale': adv.headingScale ?? 1,
    '--inv-base': `${adv.baseSize ?? 16}px`,
    '--inv-radius': `${theme.options.radius}px`,
    '--inv-primary-light': mix(p.primary, '#FFFFFF', 0.3),
    '--inv-accent-deep': ensureContrast(p.accent, p.surface, 3),
    '--inv-env-flap': mix(p.primary, '#FFFFFF', 0.55),
    '--inv-env-back': mix(p.primary, '#FFFFFF', 0.62),
    '--inv-env-front': mix(p.primary, '#FFFFFF', 0.7),
    '--inv-env-bottom': mix(p.primary, '#FFFFFF', 0.78),
    '--inv-env-bg2': mix(p.primary, '#FFFFFF', 0.8),
    '--inv-env-bg3': mix(p.primary, '#FFFFFF', 0.72),
    '--inv-seal-1': mix(p.accent, '#FFFFFF', 0.45),
    '--inv-seal-ink': mix(p.accent, '#000000', 0.6),
    '--inv-curtain': dark ? p.surface : p.primary,
    '--inv-curtain-ink': dark ? p.text : onColor(p.primary, '#1A1A1A', '#FFF9F0'),
    '--inv-curtain-accent': dark ? p.accent : mix(p.accent, '#FFFFFF', 0.35),
  };
  if (adv.letterSpacing !== undefined && !script) vars['--inv-h-ls'] = `${adv.letterSpacing}em`;

  // Card front keeps the template's display typography (and custom heading/body size & alignment) in every layout.
  const baseSize = adv.baseSize ?? 16;
  const headingScale = adv.headingScale ?? 1;
  const textAlign = theme.options.textAlign ?? 'center';
  vars['--inv-card-font-h'] = fonts.heading;
  vars['--inv-card-font-b'] = fonts.body;
  vars['--inv-card-h-weight'] = script ? 400 : fonts.headingWeight;
  vars['--inv-card-h-scale'] = headingScale;
  vars['--inv-body-scale'] = baseSize / 16;
  vars['--inv-text-align'] = textAlign;
  vars['--inv-font-ui'] = UI_FONT;

  // Stationery (card + envelope) colors
  const st = themeStationery(theme);
  vars['--st-env'] = st.envelopeColor;
  vars['--st-env-shade'] = mix(st.envelopeColor, '#000000', 0.08);
  vars['--st-env-deep'] = mix(st.envelopeColor, '#000000', 0.16);
  vars['--st-env-light'] = mix(st.envelopeColor, '#FFFFFF', 0.12);
  vars['--st-liner'] = linerBackground(st.liner, st.linerColor, st.linerInk);
  vars['--st-seal'] = st.sealColor;
  vars['--st-seal-light'] = mix(st.sealColor, '#FFFFFF', 0.28);
  vars['--st-seal-deep'] = mix(st.sealColor, '#000000', 0.3);
  vars['--st-card'] = st.cardColor;
  vars['--st-card-ink'] = ensureContrast(p.primary, st.cardColor, 3);
  vars['--st-card-text'] = ensureContrast(p.text, st.cardColor, 7);
  vars['--st-card-muted'] = ensureContrast(p.muted, st.cardColor, 4.5);
  vars['--st-backdrop'] = st.backdropColor;

  if (layout === 'stationery') {
    // The event page under the card is clean UI: Google Sans, neutral ink.
    vars['--inv-font-h'] = UI_FONT;
    vars['--inv-font-b'] = UI_FONT;
    vars['--inv-h-weight'] = 500;
    vars['--inv-h-scale'] = 1;
    vars['--inv-heading'] = text;
    vars['--sc-btn-bg'] = dark ? p.primary : ensureContrast(p.primary, '#FFFFFF', 4.6);
    vars['--sc-btn-bg-2'] = dark
      ? mix(p.primary, '#FFFFFF', 0.12)
      : mix(ensureContrast(p.primary, '#FFFFFF', 4.6), '#000000', 0.12);
    vars['--sc-btn-ink'] = dark ? onColor(p.primary) : '#FFFFFF';
  }
  return {
    style: {
      ...(vars as CSSProperties),
      background: layout === 'stationery' ? st.backdropColor : backgroundCss(theme),
      color: text,
    },
    script,
    dark,
  };
}
