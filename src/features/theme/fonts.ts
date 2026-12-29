import { useEffect } from 'react';

/** Adds a <link rel="stylesheet"> once per URL (Google Fonts for previews). */
export function ensureStylesheet(href: string): void {
  if (typeof document === 'undefined') return;
  if (document.head.querySelector(`link[data-font-href="${CSS.escape(href)}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.fontHref = href;
  document.head.appendChild(link);
}

export function useStylesheets(hrefs: readonly string[]): void {
  const key = hrefs.join('|');
  useEffect(() => {
    for (const h of key.split('|')) if (h) ensureStylesheet(h);
  }, [key]);
}
