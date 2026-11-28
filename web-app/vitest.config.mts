import { defineConfig } from 'vitest/config';

// Se lanza con `npm test` (scripts/vitest.mjs), que corrige la letra de unidad en Windows.
export default defineConfig({
  resolve: {
    // Usa los alias de tsconfig.json (p. ej. "@/...").
    tsconfigPaths: true,
  },
  test: {
    // Lógica pura en Node; los tests de componentes (*.test.tsx) en un navegador simulado.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
});
