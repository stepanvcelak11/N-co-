/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

// `vite build --mode pc` makes one self-contained HTML file (fonts, code and styles inlined)
// that plays offline straight from disk; the normal build ships it as balance-of-iron.html.

export default defineConfig(({ mode }) => mode === 'pc' ? {
  base: './',
  plugins: [react(), viteSingleFile()],
  resolve: { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/pc/pwa-stub.ts', import.meta.url)) } },
  build: { outDir: 'dist-pc', assetsInlineLimit: 100_000_000 },
} : {
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Balance of Iron',
        short_name: 'Balance of Iron',
        description: 'Strategická simulace zbrojní manufaktury mezi dvěma válčícími mocnostmi.',
        lang: 'cs',
        display: 'standalone',
        orientation: 'landscape',
        theme_color: '#0a0d13',
        background_color: '#0a0d13',
        start_url: './',
        scope: './',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,svg,png,ico,ttf,woff,woff2,webmanifest}', 'index.html'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // React and Zustand change rarely: a separate chunk stays cached across game updates.
        manualChunks: { vendor: ['react', 'react-dom', 'zustand'] },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
