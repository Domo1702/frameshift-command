import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import previewConfig from './src-tauri/tauri.preview.conf.json';

const browserTest = process.env.FRAMESHIFT_BROWSER_TEST === '1';

export default defineConfig(({ mode }) => ({
  define: {
    __FRAMESHIFT_PREVIEW__: JSON.stringify(mode === 'preview'),
    __FRAMESHIFT_PREVIEW_VERSION__: JSON.stringify(
      process.env.FRAMESHIFT_PREVIEW_VERSION ?? previewConfig.version,
    ),
  },
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // WHY: Dev-server reloads destroy active fixture pages during the browser suite.
    hmr: !browserTest,
    watch: browserTest ? null : { ignored: ['**/src-tauri/target/**', '**/.tools/**'] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
