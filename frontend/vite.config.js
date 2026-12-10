import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Configuration Vite — DocuWare ENSPD
// Le proxy de développement renvoie les appels /api vers le back Django local.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // L'enregistrement du service worker est géré par main.jsx : en mode
      // démonstration (VITE_USE_MOCKS), MSW contrôle les requêtes et le SW
      // PWA ne doit pas s'enregistrer (conflit d'interception).
      injectRegister: 'null',
      includeAssets: ['favicon.svg', 'logo-enspd.svg'],
      manifest: {
        name: 'DocuWare — GED ENSPD',
        short_name: 'DocuWare',
        description:
          "Gestion électronique des documents de l'École Nationale Supérieure Polytechnique de Douala : dépôt, validation, recherche, scan OCR.",
        lang: 'fr',
        theme_color: '#00355F',
        background_color: '#F5F7FA',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        // Aucune consultation de documents hors ligne au MVP : aucune route API ni
        // URL signée n'est mise en cache à l'exécution (cache runtime désactivé).
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  preview: { port: 4173 },
  build: { sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/tests/installation.js',
    css: false,
    testTimeout: 15000,
  },
});
