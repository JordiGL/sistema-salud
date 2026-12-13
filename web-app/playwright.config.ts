import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 3100;
const API_PORT = 4010;

/**
 * Tests de extremo a extremo: la web real (build de producción) contra una API simulada
 * en memoria (e2e/mock-api.mjs), para no tocar la base de datos.
 * Requiere `npm run build` antes.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'es-ES',
    // Distinta de la del servidor (UTC en la CI, Madrid en local): así salen los errores de hidratación por fechas.
    timezoneId: 'America/New_York',
    trace: 'retain-on-failure',
    // Sin animaciones: no hacen fallar a los tests por esperar a medias.
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/mock-api.mjs',
      port: API_PORT,
      env: { MOCK_API_PORT: String(API_PORT) },
      reuseExistingServer: false,
    },
    {
      command: `npx next start -p ${WEB_PORT}`,
      port: WEB_PORT,
      // Todos los tests inician sesión desde la misma IP: el límite normal (5/min) los cortaría.
      env: { API_URL: `http://localhost:${API_PORT}`, LOGIN_RATE_LIMIT: '1000' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
