import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Marlo-Soft',
        short_name: 'Marlo-Soft',
        description: 'Evidencia pestovateľského pálenia',
        lang: 'sk',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f5f2ec',
        theme_color: '#9c4a1c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['api/**', 'tesseract/**', 'adresy/**', 'rezervacia/**'],
        navigateFallbackDenylist: [/\/api\//, /\/rezervacia\//],
        // Čítačka OP je veľká (asi 15 MB): stiahne sa pri prvom skenovaní a potom ostane v zariadení.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/tesseract/'),
            handler: 'CacheFirst',
            options: { cacheName: 'citacka-op', expiration: { maxEntries: 10 } },
          },
          {
            // Register adries: balíky obcí sa stiahnu pri prvom použití a ostanú v zariadení.
            urlPattern: ({ url }) => url.pathname.includes('/adresy/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'register-adries', expiration: { maxEntries: 60 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
});
