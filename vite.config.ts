import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// GitHub Pages project site: https://myspecialdayinvitation.github.io/invitation-platform/
export const BASE_PATH = '/invitation-platform/';

export default defineConfig({
  base: BASE_PATH,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  // Pre-bundle deps that are only reached through lazy admin routes, so the dev
  // server never reloads the page mid-session (or mid-test) to optimise them.
  optimizeDeps: { include: ['react-easy-crop', 'papaparse', '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'] },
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
});
