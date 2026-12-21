/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

// Writes <link rel="alternate" hreflang> for every UI language, based on the canonical URL.
const LOCALES = ['es', 'en', 'pt', 'fr', 'de', 'it'];
const hreflang = (): Plugin => ({
  name: 'hreflang',
  transformIndexHtml(html) {
    const base = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if (!base) return html;
    const links = LOCALES.map((l) => `<link rel="alternate" hreflang="${l}" href="${l === 'es' ? base : `${base}?lang=${l}`}" />`);
    links.push(`<link rel="alternate" hreflang="x-default" href="${base}" />`);
    return html.replace('<!--HREFLANG-->', links.join('\n    '));
  },
});


export default defineConfig({
  plugins: [hreflang()],
  test: { testTimeout: 90000, hookTimeout: 90000 },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  server: {
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws: https://hexi.wokwi.com; worker-src 'self' blob:",
    },
  },
});
