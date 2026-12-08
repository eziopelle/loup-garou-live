import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        name: 'Loup-Garou Live · Joueurs du XI',
        short_name: 'Loup-Garou',
        description: 'Le Loup-Garou grandeur nature : chaque joueur dans sa pièce, avec son téléphone.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0a2119',
        theme_color: '#0a2119',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo-joueurs-du-xi.jpg'],
      workbox: { navigateFallbackDenylist: [/^\/api\//] },
    }),
  ],
  // En développement, l'API et les WebSocket partent vers `wrangler dev`.
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true } } },
});
