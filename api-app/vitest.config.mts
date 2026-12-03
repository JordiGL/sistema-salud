import { defineConfig } from 'vitest/config';

// Se lanza con `npm test` (scripts/vitest.mjs), que corrige la letra de unidad en Windows.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts'],
  },
});
