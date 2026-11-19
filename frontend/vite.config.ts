import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localCacheDir = path.resolve(__dirname, '.vite-cache');
const isWindowsVitest = process.platform === 'win32' && Boolean(process.env.VITEST);

// Garante diretório de cache e token local do Vitest 5 dentro do workspace no Windows
if (isWindowsVitest) {
  try {
    const vitestTokenDir = path.join(localCacheDir, 'vitest');
    const vitestTokenFile = path.join(vitestTokenDir, '.vitest-secret-token');
    if (!fs.existsSync(vitestTokenFile)) {
      fs.mkdirSync(vitestTokenDir, { recursive: true });
      fs.writeFileSync(vitestTokenFile, 'ds-conhecimento-vitest-local-token\n', 'utf-8');
    }
    process.env.LOCALAPPDATA = localCacheDir;
  } catch {
    // fallback silencioso
  }
}

export default defineConfig({
  cacheDir: isWindowsVitest ? localCacheDir : undefined,
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    fsModuleCache: false,
  },
});
