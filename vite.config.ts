import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// El proxy /rest evita CORS en desarrollo: el navegador habla con Vite
// y Vite reenvía a Navidrome.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // El SW se registra a mano en src/lib/sw-update.ts (necesitamos
      // updateViaCache + recarga al actualizar; el registro que inyecta el
      // plugin no hace ni lo uno ni lo otro y dejaba la app una versión atrás).
      injectRegister: null,
      manifest: {
        name: 'BeatWave',
        short_name: 'BeatWave',
        description: 'Tu música, tu servidor',
        lang: 'es',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // No cachear el streaming de audio en el SW (las descargas offline
        // se manejan aparte con IndexedDB + data: URLs; ver src/lib/downloads.ts).
        navigateFallbackDenylist: [/^\/rest\//],
        runtimeCaching: [
          {
            // Subsets de Inter que el navegador realmente use.
            urlPattern: /\.woff2$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /\/rest\/getCoverArt/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cover-art',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    proxy: {
      '/rest': {
        target: process.env.NAVIDROME_URL ?? 'http://localhost:4533',
        changeOrigin: true,
      },
      // Backend de descargas (spotdl), ver server/index.mjs.
      '/api': {
        target: process.env.SPOTDL_SERVER_URL ?? 'http://localhost:4600',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    // Permite acceder vía Tailscale (https://beatwave.<tailnet>.ts.net)
    allowedHosts: ['.ts.net'],
    proxy: {
      '/rest': {
        target: process.env.NAVIDROME_URL ?? 'http://localhost:4533',
        changeOrigin: true,
      },
      '/api': {
        target: process.env.SPOTDL_SERVER_URL ?? 'http://localhost:4600',
        changeOrigin: true,
      },
    },
  },
})
