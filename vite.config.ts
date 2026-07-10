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
      manifest: {
        name: 'BeatWave',
        short_name: 'BeatWave',
        description: 'Tu música, tu servidor',
        lang: 'es',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0b0f',
        theme_color: '#0b0b0f',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // No cachear el streaming de audio en el SW (las descargas offline
        // se manejan aparte con IndexedDB).
        navigateFallbackDenylist: [/^\/rest\//],
        runtimeCaching: [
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
    },
  },
  preview: {
    host: true,
    port: 4173,
    proxy: {
      '/rest': {
        target: process.env.NAVIDROME_URL ?? 'http://localhost:4533',
        changeOrigin: true,
      },
    },
  },
})
