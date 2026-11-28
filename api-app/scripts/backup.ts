// Copia de seguridad completa de la base de datos en un archivo JSON local.
// Uso (desde api-app):  npm run backup
// El archivo queda en api-app/backups/ (fuera de git). Contiene datos de salud y los
// usuarios (con la contraseña cifrada): guárdalo en un sitio seguro.
import { mkdirSync, writeFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

process.loadEnvFile();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

const [healthMetrics, healthEvents, users, settings, pushSubscriptions] = await Promise.all([
  prisma.healthMetric.findMany({ orderBy: { createdAt: 'asc' } }),
  prisma.healthEvent.findMany({ orderBy: { date: 'asc' } }),
  prisma.user.findMany(),
  prisma.setting.findMany(),
  prisma.pushSubscription.findMany(),
]);
await prisma.$disconnect();

const backup = {
  app: 'vital.ai',
  version: 1,
  createdAt: new Date().toISOString(),
  tables: { healthMetrics, healthEvents, users, settings, pushSubscriptions },
};

mkdirSync('backups', { recursive: true });
const file = `backups/backup-${backup.createdAt.replace(/[:.]/g, '-')}.json`;
writeFileSync(file, JSON.stringify(backup, null, 2));

console.log(`Copia guardada en api-app/${file}`);
for (const [table, rows] of Object.entries(backup.tables)) console.log(`  ${table}: ${rows.length}`);
