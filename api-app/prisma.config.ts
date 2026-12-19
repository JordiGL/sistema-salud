import { defineConfig } from 'prisma/config';
import { assertSafeCommand } from './scripts/local-db-guard.js';

// Prisma 7 ya no lee el .env por su cuenta.
try {
  process.loadEnvFile();
} catch {
  // Sin .env (CI, Vercel): las variables vienen del entorno.
}

// Lo que puede borrar datos (`migrate dev`, `reset`…) solo se permite en una base local.
assertSafeCommand(
  process.argv,
  process.env.DIRECT_URL ?? process.env.DATABASE_URL,
);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // La CLI (migrate) usa la conexión directa; la app usa el pooler (DATABASE_URL).
  datasource: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '' },
});
