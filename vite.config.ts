import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // GitHub Pages sert le site sous le nom du dépôt.
  base: '/GlaGlaGames/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'] },
      manifest: {
        name: 'GlaGlaGames',
        short_name: 'GlaGlaGames',
        description: 'Des jeux de soirée, sur vos téléphones.',
        lang: 'fr',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: 'icone-app-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-app-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-android-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icone-android-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
