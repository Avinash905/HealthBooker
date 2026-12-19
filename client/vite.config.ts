import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_');
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  // Link previews need absolute URLs.
  const siteUrl = env.VITE_SITE_URL || (vercelUrl ? `https://${vercelUrl}` : '');

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'site-url',
        transformIndexHtml: (html: string) => html.replaceAll('__SITE_URL__', siteUrl.replace(/\/$/, '')),
      },
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      proxy: { '/api': 'http://localhost:5000', '/sitemap.xml': 'http://localhost:5000' },
    },
    build: { chunkSizeWarningLimit: 1600 },
    test: {
      environment: 'jsdom',
      include: ['test/**/*.test.tsx'],
      setupFiles: './test/setup.ts',
      css: false,
    },
  };
});
