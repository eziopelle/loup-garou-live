import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Loup-Garou Live',
        short_name: 'Loup-Garou',
        lang: 'fr',
        display: 'standalone',
        background_color: '#12121a',
        theme_color: '#12121a',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: { navigateFallbackDenylist: [/^\/api\//] },
    }),
  ],
  // En développement, l'API et les WebSocket partent vers `wrangler dev`.
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } },
});
