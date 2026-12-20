import { defineConfig } from 'tsup';

// ESM with type declarations; platform-neutral so the package works in Node.js and browsers.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'neutral',
  target: 'es2023',
  dts: true,
  sourcemap: true,
  clean: true,
});
