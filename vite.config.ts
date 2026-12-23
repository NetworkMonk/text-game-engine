import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the built site works in any folder of any host.
  base: './',
  // Files stay files: the page's security policy blocks data: addresses.
  build: { assetsInlineLimit: 0, target: 'es2023' },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
});
