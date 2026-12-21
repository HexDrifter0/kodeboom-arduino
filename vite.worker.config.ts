import { defineConfig } from 'vite';

// The AVR emulator worker is built on its own, to a fixed path (/exec-worker.js), so it gets its own CSP
// (no network at all: connect-src falls back to default-src 'none').
export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: false,
    assetsInlineLimit: 0,
    lib: { entry: 'src/exec-worker.ts', formats: ['es'], fileName: () => 'exec-worker.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
