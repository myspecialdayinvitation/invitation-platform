import type { Palette, TextureKey } from '@/lib/catalog/theme';
import type { ThemeSettings } from '@/features/theme/model';
import { alpha, mix } from './helpers';

/** Background textures as CSS layers (gradients + tiny inline SVG data URIs). */
const svg = (body: string, w: number, h: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`,
  )}")`;

const noise = (opacity: number) =>
  svg(
    `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.25 0 0 0 0 0.2 0 0 0 0 0.15 0 0 0 ${opacity} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/>`,
    220,
    220,
  );

function textureLayers(key: TextureKey, p: Palette): string[] {
  switch (key) {
    case 'paper':
      return [
        `${noise(0.05)} 0 0/220px 220px repeat`,
        `radial-gradient(ellipse at 50% 0%, ${alpha(p.surface, 0.7)}, transparent 60%)`,
      ];
    case 'linen':
      return [
        `${noise(0.035)} 0 0/220px 220px repeat`,
        `repeating-linear-gradient(0deg, ${alpha(p.text, 0.028)} 0 1px, transparent 1px 4px)`,
        `repeating-linear-gradient(90deg, ${alpha(p.text, 0.022)} 0 1px, transparent 1px 4px)`,
      ];
    case 'kraft':
      return [
        `${noise(0.09)} 0 0/220px 220px repeat`,
        `radial-gradient(ellipse at 50% 30%, ${alpha('#FFFFFF', 0.35)}, transparent 70%)`,
      ];
    case 'dots':
      return [`radial-gradient(${alpha(p.primary, 0.13)} 1.3px, transparent 1.8px) 0 0/22px 22px`];
    case 'confetti': {
      const c = [p.primary, p.accent, mix(p.accent, p.primary, 0.5), mix(p.secondary, p.text, 0.25)];
      const shapes = [
        `<circle cx='20' cy='24' r='3' fill='${c[0]}'/>`,
        `<rect x='88' y='14' width='6' height='6' rx='1' fill='${c[1]}' transform='rotate(25 91 17)'/>`,
        `<path d='M150 40 l6 -3 l-1 7z' fill='${c[2]}'/>`,
        `<circle cx='60' cy='86' r='2.4' fill='${c[1]}'/>`,
        `<rect x='126' y='96' width='9' height='3' rx='1.5' fill='${c[0]}' transform='rotate(-30 130 97)'/>`,
        `<circle cx='164' cy='132' r='3' fill='${c[3]}'/>`,
        `<rect x='28' y='140' width='8' height='3' rx='1.5' fill='${c[2]}' transform='rotate(40 32 141)'/>`,
        `<circle cx='100' cy='160' r='2' fill='${c[0]}'/>`,
        `<path d='M76 44 l5 5 l-7 1z' fill='${c[3]}'/>`,
      ].join('');
      return [`${svg(`<g opacity='.32'>${shapes}</g>`, 180, 180)} 0 0/180px 180px repeat`];
    }
    case 'palm': {
      const frond = (x: number, y: number, r: number, s: number) =>
        `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='${p.primary}'>` +
        Array.from({ length: 9 }, (_, i) => {
          const a = -60 + i * 15;
          return `<path d='M0 0 C20 -6 60 -8 92 -2 C60 4 20 6 0 0Z' transform='rotate(${a})'/>`;
        }).join('') +
        `</g>`;
      return [
        `${svg(`<g opacity='.055'>${frond(380, 30, 140, 1.6)}${frond(30, 360, -40, 1.4)}</g>`, 420, 420)} 0 0/420px 420px repeat`,
      ];
    }
    case 'banig': {
      // Woven mat: two diagonal ribbons in accent/primary tints + a soft warp.
      return [
        `repeating-linear-gradient(45deg, ${alpha(p.accent, 0.075)} 0 7px, transparent 7px 14px)`,
        `repeating-linear-gradient(-45deg, ${alpha(p.primary, 0.045)} 0 7px, transparent 7px 14px)`,
        `repeating-linear-gradient(0deg, transparent 0 55px, ${alpha(p.primary, 0.05)} 55px 58px, transparent 58px 62px, ${alpha(p.accent, 0.07)} 62px 64px)`,
      ];
    }
    case 'grid':
      return [
        `linear-gradient(${alpha(p.primary, 0.07)} 1px, transparent 1px) 0 0/120px 120px`,
        `linear-gradient(90deg, ${alpha(p.primary, 0.07)} 1px, transparent 1px) 0 0/120px 120px`,
        `linear-gradient(${alpha(p.primary, 0.035)} 1px, transparent 1px) 0 0/24px 24px`,
        `linear-gradient(90deg, ${alpha(p.primary, 0.035)} 1px, transparent 1px) 0 0/24px 24px`,
      ];
    case 'deco': {
      const arcs = `<g fill='none' stroke='${p.accent}' stroke-width='1'><path d='M0 40a40 40 0 0 1 80 0M10 40a30 30 0 0 1 60 0M20 40a20 20 0 0 1 40 0M-40 0a40 40 0 0 1 80 0M40 0a40 40 0 0 1 80 0M-30 0a30 30 0 0 1 60 0M50 0a30 30 0 0 1 60 0'/></g>`;
      return [`${svg(`<g opacity='.08'>${arcs}</g>`, 80, 40)} 0 0/80px 40px repeat`];
    }
    case 'blush':
      return [
        `radial-gradient(circle at 10% 8%, ${p.secondary} 0, transparent 38%)`,
        `radial-gradient(circle at 92% 26%, ${mix(p.accent, '#FFFFFF', 0.78)} 0, transparent 34%)`,
        `radial-gradient(circle at 18% 62%, ${mix(p.secondary, p.primary, 0.04)} 0, transparent 36%)`,
        `radial-gradient(circle at 85% 88%, ${p.secondary} 0, transparent 34%)`,
      ];
    case 'none':
    default:
      return [];
  }
}

/** CSS `background` shorthand for the invitation root. */
export function backgroundCss(theme: ThemeSettings): string {
  const p = theme.palette;
  const bg = theme.background;
  if (bg.type === 'gradient' && bg.value.trim()) {
    const layers = bg.texture && bg.texture !== 'none' ? textureLayers(bg.texture, p) : [];
    return [...layers, `${bg.value} ${p.background}`].join(', ');
  }
  if (bg.type === 'texture' && bg.texture) {
    return [...textureLayers(bg.texture, p), p.background].join(', ');
  }
  const color = /^#[0-9a-f]{6}$/i.test(bg.value) ? bg.value : p.background;
  return color;
}
