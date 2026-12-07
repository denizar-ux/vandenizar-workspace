import { defineConfig } from 'vitest/config';
export default defineConfig({
  // The pages are Preact JSX; without this the test runner compiles them to React.createElement.
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  test: { environment: 'jsdom', globals: true, setupFiles: ['fake-indexeddb/auto'] },
});
