import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// GitHub Pages project site: https://myspecialdayinvitation.github.io/invitation-platform/
export const BASE_PATH = '/invitation-platform/';

/**
 * Content-Security-Policy for production builds (GitHub Pages cannot send
 * HTTP headers, so it is a <meta http-equiv>; frame-ancestors / report-uri
 * are not available that way). Dev keeps Vite's inline HMR client working.
 * img/media allow any https source because admins may paste image or music
 * URLs from other sites; scripts are strictly same-origin (no inline JS).
 */
export function contentSecurityPolicy(supabaseUrl: string): string {
  let sb = '';
  let wss = '';
  let secure = true;
  try {
    const u = new URL(supabaseUrl);
    sb = u.origin;
    secure = u.protocol === 'https:';
    // local stack (http://127.0.0.1) uses ws://; production uses wss://
    wss = `${secure ? 'wss' : 'ws'}://${u.host}`;
  } catch {
    /* missing env: the app shows its configuration screen */
  }
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    `connect-src 'self' ${sb} ${wss} https://api.github.com`.replace(/\s+/g, ' ').trim(),
    'frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://maps.google.com https://www.google.com',
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(secure ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

function cspPlugin(supabaseUrl: string): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!-- csp -->',
        `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(supabaseUrl)}" />`,
      );
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: BASE_PATH,
  plugins: [react(), tailwindcss(), cspPlugin(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL ?? '')],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  // Pre-bundle deps that are only reached through lazy admin routes, so the dev
  // server never reloads the page mid-session (or mid-test) to optimise them.
  optimizeDeps: {
    include: [
      'qrcode',
      'react-easy-crop',
      'papaparse',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
    ],
  },
  preview: { port: 4173, strictPort: true, host: '127.0.0.1' },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: cached across deploys, so updates only re-download app code.
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'vendor-supabase', test: /node_modules[\\/](@supabase|iceberg-js|tslib)[\\/]/ },
          ],
        },
      },
    },
  },
}));
