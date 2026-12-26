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

try {
  process.loadEnvFile();
} catch {
  // Sin .env (CI): las variables vienen del entorno.
}
const dir = process.env.BACKUP_DIR?.trim();
const password = process.env.BACKUP_PASSWORD ?? '';
if (dir && password.length < 12) {
  // Nunca se sube nada sin cifrar.
  console.error(
    'Con BACKUP_DIR hace falta BACKUP_PASSWORD de al menos 12 caracteres.',
  );
  process.exit(1);
}
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  }),
});

// Se lee con SQL y no con los modelos de Prisma, para que funcione con la base de datos tal y
// como esté: también antes de aplicar una migración (justo cuando más falta hace la copia).
// Nombre en la copia → tabla. Las que todavía no existen se omiten.
const TABLES = {
  users: 'User',
  profiles: 'profiles',
  profileMembers: 'profile_members',
  profileAlerts: 'profile_alerts',
  userModules: 'user_modules',
  devices: 'devices',
  customMeasures: 'custom_measures',
  healthMetrics: 'health_metrics',
  healthEvents: 'health_events',
  settings: 'Setting',
  pushSubscriptions: 'push_subscriptions',
  passkeys: 'passkeys',
} as const;

const existing = new Set(
  (
    await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
  ).map((t) => t.table_name),
);
const tables: Record<string, unknown[]> = {};
for (const [name, table] of Object.entries(TABLES)) {
  if (!existing.has(table)) continue;
  // Nombre fijo de la lista de arriba, nunca de fuera.
  tables[name] = await prisma.$queryRawUnsafe<unknown[]>(
    `SELECT * FROM "${table}"`,
  );
}

const backup = {
  app: 'vital.ai',
  // 1: antes de los perfiles; 2: con perfiles (MEJORAS-12).
  version: existing.has('profiles') ? 2 : 1,
  createdAt: new Date().toISOString(),
  tables,
};

const now = new Date(backup.createdAt);
if (dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, backupName(now));
  writeFileSync(file, encryptBackup(JSON.stringify(backup), password));
  const old = backupsToDelete(readdirSync(dir), now);
  for (const name of old) rmSync(join(dir, name));
  console.log(
    `${backup.createdAt} Copia cifrada guardada en ${file} (borradas ${old.length} antiguas)`,
  );
  await recordDate();
} else {
  mkdirSync('backups', { recursive: true });
  const file = `backups/backup-${backup.createdAt.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(backup, null, 2));
  console.log(`Copia guardada en api-app/${file}`);
}
for (const [table, rows] of Object.entries(backup.tables))
  console.log(`  ${table}: ${rows.length}`);
await prisma.$disconnect();

/** Apunta la fecha: Vitalai avisa si pasan días sin copia. La copia vale aunque esto falle. */
async function recordDate() {
  // La tabla puede faltar todavía: se copia justo antes de migrar.
  if (!existing.has('backup_state')) return;
  try {
    await prisma.backupState.upsert({
      where: { id: 'last' },
      create: { id: 'last', lastAt: now },
      update: { lastAt: now },
    });
  } catch (error) {
    console.error(
      `La copia está hecha, pero no se ha podido apuntar su fecha: ${String(error)}`,
    );
  }
}
