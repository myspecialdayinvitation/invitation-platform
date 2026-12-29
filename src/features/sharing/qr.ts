import QRCode from 'qrcode';

/**
 * QR codes are generated entirely in the browser (works offline; nothing is
 * sent to a third-party service). Quiet zone = 4 modules (QR spec minimum).
 * Error correction "M" keeps codes small and scannable; there is no logo in
 * the centre, so higher correction is not needed.
 */
export interface QrOptions {
  dark?: string;
  light?: string;
  /** PNG width in pixels (includes the quiet zone) */
  size?: number;
  margin?: number;
}

const DEFAULTS = { dark: '#111111', light: '#FFFFFF', size: 1024, margin: 4 } as const;

function opts(o: QrOptions) {
  return {
    errorCorrectionLevel: 'M' as const,
    margin: o.margin ?? DEFAULTS.margin,
    color: { dark: o.dark ?? DEFAULTS.dark, light: o.light ?? DEFAULTS.light },
  };
}

export async function qrPngDataUrl(text: string, o: QrOptions = {}): Promise<string> {
  return QRCode.toDataURL(text, { ...opts(o), width: o.size ?? DEFAULTS.size, type: 'image/png' });
}

export async function qrSvg(text: string, o: QrOptions = {}): Promise<string> {
  return QRCode.toString(text, { ...opts(o), type: 'svg' });
}

/** Number of modules per side (without quiet zone) - used by tests. */
export function qrModuleCount(text: string): number {
  return QRCode.create(text, { errorCorrectionLevel: 'M' }).modules.size;
}

export function qrFileName(slug: string, suffix = ''): string {
  const s = slug.replace(/[^a-z0-9-]/gi, '').slice(0, 80) || 'invitation';
  return `${s}${suffix ? `-${suffix.replace(/[^a-z0-9-]/gi, '').toLowerCase()}` : ''}-qr`;
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadText(text: string, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  downloadDataUrl(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
