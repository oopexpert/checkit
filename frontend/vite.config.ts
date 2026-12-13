import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const apiTarget = process.env.CHECKIT_API_TARGET ?? 'http://127.0.0.1:18080';

export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: './index.html' } },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    globalSetup: ['./src/test/globalSetup.ts'],
    css: false,
  },
});
