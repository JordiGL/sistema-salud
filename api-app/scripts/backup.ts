// Copia de seguridad completa de la base de datos.
// Uso (desde api-app):  npm run backup
// Con BACKUP_DIR en el .env (p. ej. una carpeta de Google Drive) la copia se guarda allí
// cifrada con BACKUP_PASSWORD y se borran las que sobran. Sin BACKUP_DIR queda sin cifrar
// en api-app/backups/ (fuera de git). Contiene datos de salud y los usuarios.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { backupName, backupsToDelete, encryptBackup } from './backup-files.js';

process.loadEnvFile();
const dir = process.env.BACKUP_DIR?.trim();
const password = process.env.BACKUP_PASSWORD ?? '';
if (dir && password.length < 12) {
  // Nunca se sube nada sin cifrar.
  console.error('Con BACKUP_DIR hace falta BACKUP_PASSWORD de al menos 12 caracteres.');
  process.exit(1);
}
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

const now = new Date(backup.createdAt);
if (dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, backupName(now));
  writeFileSync(file, encryptBackup(JSON.stringify(backup), password));
  const old = backupsToDelete(readdirSync(dir), now);
  for (const name of old) rmSync(join(dir, name));
  console.log(`${backup.createdAt} Copia cifrada guardada en ${file} (borradas ${old.length} antiguas)`);
} else {
  mkdirSync('backups', { recursive: true });
  const file = `backups/backup-${backup.createdAt.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(backup, null, 2));
  console.log(`Copia guardada en api-app/${file}`);
}
for (const [table, rows] of Object.entries(backup.tables)) console.log(`  ${table}: ${rows.length}`);
