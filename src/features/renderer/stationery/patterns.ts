import type { LinerPattern, StampMotif } from '@/lib/catalog/theme';

/**
 * Original SVG artwork for the stationery experience: envelope liner
 * patterns and postage-stamp motifs. Everything is drawn here (no external
 * images), parameterised by color so every template can tint it.
 */
const enc = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const tile = (w: number, h: number, body: string, bg?: string) =>
  enc(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${
      bg ? `<rect width='${w}' height='${h}' fill='${bg}'/>` : ''
    }${body}</svg>`,
  );

/** A single line-art bloom (five petals + center + two leaves). */
function bloom(x: number, y: number, r: number, rot: number, ink: string, sw = 1.1): string {
  const petals = Array.from({ length: 5 }, (_, i) => {
    const a = (i * 72 * Math.PI) / 180;
    const px = Math.cos(a) * r * 0.62;
    const py = Math.sin(a) * r * 0.62;
    return `<ellipse cx='${px.toFixed(2)}' cy='${py.toFixed(2)}' rx='${(r * 0.46).toFixed(2)}' ry='${(r * 0.3).toFixed(2)}' transform='rotate(${i * 72} ${px.toFixed(2)} ${py.toFixed(2)})'/>`;
  }).join('');
  const leaf = (a: number) =>
    `<path transform='rotate(${a})' d='M0 ${r * 0.9} C ${r * 0.5} ${r * 1.3}, ${r * 0.5} ${r * 1.9}, 0 ${r * 2.2} C ${-r * 0.5} ${r * 1.9}, ${-r * 0.5} ${r * 1.3}, 0 ${r * 0.9} Z M0 ${r * 1} L0 ${r * 2.1}'/>`;
  return `<g transform='translate(${x} ${y}) rotate(${rot})' fill='none' stroke='${ink}' stroke-width='${sw}' stroke-linejoin='round' stroke-linecap='round'>${petals}<circle r='${(r * 0.22).toFixed(2)}'/>${leaf(150)}${leaf(215)}</g>`;
}

function leafSprig(x: number, y: number, s: number, rot: number, ink: string): string {
  const leaves = [0, 1, 2, 3]
    .map((i) => {
      const yy = -i * 9;
      const side = i % 2 ? 1 : -1;
      return `<path d='M0 ${yy} C ${side * 7} ${yy - 2}, ${side * 9} ${yy - 8}, ${side * 2} ${yy - 11} C ${side * 1} ${yy - 6}, 0 ${yy - 3}, 0 ${yy} Z'/>`;
    })
    .join('');
  return `<g transform='translate(${x} ${y}) rotate(${rot}) scale(${s})' fill='none' stroke='${ink}' stroke-width='1' stroke-linejoin='round'><path d='M0 6 L0 -34'/>${leaves}</g>`;
}

/** CSS background (image + size) for a liner pattern. */
export function linerBackground(pattern: LinerPattern, bg: string, ink: string): string {
  switch (pattern) {
    case 'floral':
      return `${tile(
        120,
        120,
        bloom(30, 30, 12, 10, ink) +
          bloom(92, 86, 10, -25, ink) +
          leafSprig(88, 36, 0.8, 35, ink) +
          leafSprig(26, 104, 0.7, -30, ink),
        bg,
      )} 0 0 / 120px 120px repeat`;
    case 'leaves':
      return `${tile(
        96,
        96,
        leafSprig(24, 44, 1, -20, ink) + leafSprig(72, 92, 1, 25, ink) + leafSprig(78, 30, 0.7, 70, ink),
        bg,
      )} 0 0 / 96px 96px repeat`;
    case 'gingham':
      return `${tile(
        24,
        24,
        `<rect width='12' height='24' fill='${ink}' opacity='.28'/><rect width='24' height='12' fill='${ink}' opacity='.28'/>`,
        bg,
      )} 0 0 / 24px 24px repeat`;
    case 'confetti': {
      const c = (x: number, y: number, r: number) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${ink}'/>`;
      const d = (x: number, y: number, a: number) =>
        `<rect x='${x}' y='${y}' width='9' height='3' rx='1.5' fill='${ink}' opacity='.75' transform='rotate(${a} ${x + 4} ${y + 1})'/>`;
      return `${tile(
        90,
        90,
        c(12, 14, 2.5) +
          d(50, 10, 30) +
          c(78, 34, 2) +
          d(20, 52, -40) +
          c(58, 62, 3) +
          d(70, 80, 70) +
          c(30, 84, 1.8),
        bg,
      )} 0 0 / 90px 90px repeat`;
    }
    case 'stripes':
      return `${tile(
        28,
        28,
        `<path d='M-7 7 L7 -7 M0 28 L28 0 M21 35 L35 21' stroke='${ink}' stroke-width='6' opacity='.35'/>`,
        bg,
      )} 0 0 / 28px 28px repeat`;
    case 'damask': {
      const motif = `<g fill='none' stroke='${ink}' stroke-width='1.1'><path d='M40 8 C 52 20, 52 32, 40 40 C 28 32, 28 20, 40 8 Z'/><path d='M40 40 C 56 44, 64 56, 58 68 C 50 60, 44 52, 40 40 Z'/><path d='M40 40 C 24 44, 16 56, 22 68 C 30 60, 36 52, 40 40 Z'/><path d='M40 40 L40 72'/><circle cx='40' cy='24' r='3'/><path d='M30 74 Q40 66 50 74'/></g>`;
      return `${tile(80, 80, motif + `<g transform='translate(-40 -40)'>${motif}</g><g transform='translate(40 -40)'>${motif}</g><g transform='translate(-40 40)'>${motif}</g><g transform='translate(40 40)'>${motif}</g>`, bg)} 0 0 / 80px 80px repeat`;
    }
    case 'banig':
      return `${tile(
        32,
        32,
        `<g fill='${ink}' opacity='.32'><path d='M0 0h8v16H0zM16 16h8v16h-8z'/></g><g fill='${ink}' opacity='.16'><path d='M8 0h16v8H8zM24 8h8v8h-8zM0 24h16v8H0z'/></g><path d='M0 16h32M16 0v32' stroke='${ink}' stroke-width='.6' opacity='.3'/>`,
        bg,
      )} 0 0 / 32px 32px repeat`;
    case 'dots':
      return `${tile(
        28,
        28,
        `<circle cx='7' cy='7' r='3.2' fill='${ink}' opacity='.55'/><circle cx='21' cy='21' r='3.2' fill='${ink}' opacity='.55'/>`,
        bg,
      )} 0 0 / 28px 28px repeat`;
    case 'deco':
      return `${tile(
        64,
        32,
        `<g fill='none' stroke='${ink}' stroke-width='1' opacity='.7'><path d='M0 32a32 32 0 0 1 64 0M8 32a24 24 0 0 1 48 0M16 32a16 16 0 0 1 32 0M-32 0a32 32 0 0 1 64 0M32 0a32 32 0 0 1 64 0M-24 0a24 24 0 0 1 48 0M40 0a24 24 0 0 1 48 0'/></g>`,
        bg,
      )} 0 0 / 64px 32px repeat`;
    case 'stars': {
      const star = (x: number, y: number, r: number) =>
        `<path d='M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z' fill='${ink}' opacity='.65'/>`;
      const moon = `<path d='M68 20 A10 10 0 1 0 74 36 A8 8 0 1 1 68 20 Z' fill='${ink}' opacity='.55'/>`;
      return `${tile(
        96,
        96,
        star(20, 22, 7) + star(48, 54, 4.5) + star(22, 74, 5) + star(78, 72, 6) + moon,
        bg,
      )} 0 0 / 96px 96px repeat`;
    }
    case 'bows': {
      const bow = (x: number, y: number, rot: number) =>
        `<g transform='translate(${x} ${y}) rotate(${rot})' fill='none' stroke='${ink}' stroke-width='1.1' stroke-linecap='round' opacity='.65'><ellipse cx='-8' cy='0' rx='6.5' ry='4' transform='rotate(-12 -8 0)'/><ellipse cx='8' cy='0' rx='6.5' ry='4' transform='rotate(12 8 0)'/><path d='M-2 2 L-6 10 M2 2 L6 10'/><circle r='2' fill='${ink}'/></g>`;
      return `${tile(96, 96, bow(26, 28, -10) + bow(74, 72, 12), bg)} 0 0 / 96px 96px repeat`;
    }
    case 'balloons': {
      const bl = (x: number, y: number, s: number, rot: number) =>
        `<g transform='translate(${x} ${y}) rotate(${rot}) scale(${s})' fill='none' stroke='${ink}' stroke-width='1.1' opacity='.65'><ellipse cx='0' cy='-6' rx='8' ry='10'/><path d='M0 4 l-1.5 2 h3 z M0 6 C -2 10, 2 14, 0 18'/></g>`;
      return `${tile(
        96,
        96,
        bl(24, 30, 0.9, -8) + bl(72, 26, 0.75, 10) + bl(48, 76, 0.85, -4),
        bg,
      )} 0 0 / 96px 96px repeat`;
    }
    case 'solid':
    default:
      return bg;
  }
}

/** Inner artwork of a postage stamp (viewBox 0 0 40 48). */
export function stampMotifSvg(motif: StampMotif, ink: string, accent: string): string {
  const s = `fill='none' stroke='${ink}' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'`;
  switch (motif) {
    case 'heart':
      return `<path d='M20 34 C 8 26, 6 18, 11 14 C 15 11, 19 13, 20 17 C 21 13, 25 11, 29 14 C 34 18, 32 26, 20 34 Z' fill='${accent}' opacity='.85'/><path d='M20 34 C 8 26, 6 18, 11 14 C 15 11, 19 13, 20 17 C 21 13, 25 11, 29 14 C 34 18, 32 26, 20 34 Z' ${s}/>`;
    case 'crown':
      return `<path d='M9 30 L11 16 L16 22 L20 13 L24 22 L29 16 L31 30 Z' fill='${accent}' opacity='.8'/><path d='M9 30 L11 16 L16 22 L20 13 L24 22 L29 16 L31 30 Z M9 33 H31' ${s}/>`;
    case 'leaf':
      return `<path d='M12 34 C 10 22, 18 12, 30 12 C 30 24, 24 32, 12 34 Z' fill='${accent}' opacity='.7'/><path d='M12 34 C 10 22, 18 12, 30 12 C 30 24, 24 32, 12 34 Z M12 34 L26 17' ${s}/>`;
    case 'star':
      return `<path d='M20 10 L23 18.5 L32 19 L25 24.5 L27.5 33 L20 28 L12.5 33 L15 24.5 L8 19 L17 18.5 Z' fill='${accent}' opacity='.8'/><path d='M20 10 L23 18.5 L32 19 L25 24.5 L27.5 33 L20 28 L12.5 33 L15 24.5 L8 19 L17 18.5 Z' ${s}/>`;
    case 'sun':
      return `<circle cx='20' cy='23' r='6' fill='${accent}' opacity='.85'/><g ${s}><circle cx='20' cy='23' r='6'/>${Array.from(
        { length: 8 },
        (_, i) => {
          const a = (i * Math.PI) / 4;
          return `<path d='M${(20 + Math.cos(a) * 9).toFixed(1)} ${(23 + Math.sin(a) * 9).toFixed(1)} L${(20 + Math.cos(a) * 12.5).toFixed(1)} ${(23 + Math.sin(a) * 12.5).toFixed(1)}'/>`;
        },
      ).join('')}</g>`;
    case 'balloon':
      return `<ellipse cx='20' cy='19' rx='8' ry='9.5' fill='${accent}' opacity='.8'/><g ${s}><ellipse cx='20' cy='19' rx='8' ry='9.5'/><path d='M20 28.5 l-1.5 2 h3 z M20 30.5 C 18 33, 22 35, 20 38'/></g>`;
    case 'one':
      return `<circle cx='20' cy='24' r='11' fill='${accent}' opacity='.35'/><path d='M15 18 L21 13 L23 13 L23 32 L27 32 L27 35 L15 35 L15 32 L19 32 L19 19 L16 21 Z' fill='${ink}'/>`;
    case 'cake':
      return `<path d='M20 10 C 23 13, 23 16, 20 17 C 17 16, 17 13, 20 10 Z' fill='${accent}'/><rect x='18.5' y='17' width='3' height='6' fill='${ink}'/><rect x='10' y='23' width='20' height='11' rx='2' fill='${accent}' opacity='.8'/><rect x='10' y='23' width='20' height='11' rx='2' ${s}/><path d='M10 27 Q15 31 20 27 Q25 31 30 27 M8 35 H32' ${s}/>`;
    case 'teddy':
      return `<circle cx='12' cy='16' r='4' fill='${accent}' opacity='.85'/><circle cx='28' cy='16' r='4' fill='${accent}' opacity='.85'/><circle cx='20' cy='25' r='9' fill='${accent}' opacity='.85'/><g ${s}><circle cx='12' cy='16' r='4'/><circle cx='28' cy='16' r='4'/><circle cx='20' cy='25' r='9'/></g><circle cx='17' cy='23' r='1.3' fill='${ink}'/><circle cx='23' cy='23' r='1.3' fill='${ink}'/><circle cx='20' cy='26.5' r='1.6' fill='${ink}'/>`;
    case 'rainbow':
      return `<g fill='none' stroke-linecap='round'><path d='M8 31 A12 12 0 0 1 32 31' stroke='${ink}' stroke-width='2.6'/><path d='M12 31 A8 8 0 0 1 28 31' stroke='${accent}' stroke-width='2.6'/><path d='M16 31 A4 4 0 0 1 24 31' stroke='${ink}' stroke-width='1.8' opacity='.5'/></g>`;
    case 'butterfly':
      return `<ellipse cx='14' cy='20' rx='5.5' ry='4.5' transform='rotate(-22 14 20)' fill='${accent}' opacity='.85'/><ellipse cx='26' cy='20' rx='5.5' ry='4.5' transform='rotate(22 26 20)' fill='${accent}' opacity='.85'/><ellipse cx='15' cy='28' rx='4' ry='3.5' transform='rotate(20 15 28)' fill='${accent}' opacity='.65'/><ellipse cx='25' cy='28' rx='4' ry='3.5' transform='rotate(-20 25 28)' fill='${accent}' opacity='.65'/><path d='M20 15 V33' ${s}/>`;
    case 'flower':
    default:
      return `<g transform='translate(20 22)'>${Array.from({ length: 5 }, (_, i) => `<ellipse cx='0' cy='-6' rx='3.6' ry='6' fill='${accent}' opacity='.75' transform='rotate(${i * 72})'/>`).join('')}<circle r='2.6' fill='${ink}'/></g><path d='M20 30 C 20 34, 18 37, 15 39 M20 33 C 23 33, 25 35, 26 37' ${s}/>`;
  }
}
