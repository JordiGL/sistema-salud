import { defineConfig } from 'vitest/config';

// Se lanza con `npm test` (scripts/vitest.mjs), que corrige la letra de unidad en Windows.
export default defineConfig({
  resolve: {
    // Usa los alias de tsconfig.json (p. ej. "@/...").
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
