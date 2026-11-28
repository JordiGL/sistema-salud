import { defineConfig } from 'prisma/config';

// Prisma 7 ya no lee el .env por su cuenta.
try {
  process.loadEnvFile();
} catch {
  // Sin .env (CI, Vercel): las variables vienen del entorno.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // La CLI (migrate) usa la conexión directa; la app usa el pooler (DATABASE_URL).
  datasource: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '' },
});
