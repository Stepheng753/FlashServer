import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // changeOrigin stays off so the API sees the same Host as the browser's Origin (CSRF check)
    proxy: { '/api': { target: 'http://127.0.0.1:5000', changeOrigin: false } },
  },
  test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'] },
});
