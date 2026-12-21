// Base de datos ficticia en Docker (MEJORAS-26). Desde api-app:
//   npm run db:up                         arranca, crea .env.local, aplica las migraciones y,
//                                         si está vacía, mete los datos ficticios
//   npm run db:down                       la para; los datos se conservan
//   npm run db:reset                      la borra y la deja como nueva
//   npm run db:migrate -- --name <nombre> crea una migración y la prueba aquí
//     (con --create-only solo la escribe, para retocar el SQL antes de aplicarla)
// Nunca lee `.env`: ese apunta a la base real.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { ENV_FILE, localValues } from './local-env.js';
import {
  isEmptyMigration,
  migrationFolder,
  withRowLevelSecurity,
} from './local-db-migration.js';

const COMPOSE = 'docker compose -f ../docker-compose.yml';
const URL = 'postgresql://postgres:vitalai@127.0.0.1:5434/vitalai';

function run(command: string, env: NodeJS.ProcessEnv = process.env): void {
  execSync(command, { stdio: 'inherit', env });
}

/** Crea `.env.local` si falta, con valores de mentira y una clave de sesión al azar. */
function ensureEnvFile(): void {
  if (existsSync(ENV_FILE)) return;
  writeFileSync(
    ENV_FILE,
    [
      '# Base de datos ficticia (MEJORAS-26). Lo crea `npm run db:up`.',
      `DATABASE_URL="${URL}"`,
      `DIRECT_URL="${URL}"`,
      `JWT_SECRET="${randomBytes(32).toString('hex')}"`,
      'JWT_EXPIRES_IN="7d"',
      '',
    ].join('\n'),
  );
  console.log(`Creado ${ENV_FILE}`);
}

/** El entorno para Prisma: las direcciones de `.env.local`, comprobadas. */
function localEnv(): NodeJS.ProcessEnv {
  // Las variables del entorno mandan sobre las de `.env`, que Prisma también carga.
  return { ...process.env, ...localValues() };
}

function up({ seed = true } = {}): void {
  ensureEnvFile();
  const env = localEnv();
  try {
    run(`${COMPOSE} up -d --wait`);
  } catch {
    throw new Error(
      'No se pudo arrancar la base. ¿Está abierto Docker Desktop? ¿Usa otro programa el puerto 5434?',
    );
  }
  run('npx prisma migrate deploy', env);
  if (seed) run('npx tsx scripts/seed.ts', env);
}

/**
 * Crea la migración comparando la base local con `schema.prisma`. No se usa `migrate dev`: su base
 * temporal no tiene `_prisma_migrations`, que toca la migración de Row Level Security.
 */
function migrate(args: string[]): void {
  const createOnly = args.includes('--create-only');
  const name = args[args.indexOf('--name') + 1];
  const folder = `prisma/migrations/${migrationFolder(args.includes('--name') ? name : undefined, new Date())}`;
  // Sin datos ficticios: el cliente ya puede pedir columnas que la base aún no tiene.
  up({ seed: false });
  const env = localEnv();
  const sql = execSync(
    'npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script',
    { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  if (isEmptyMigration(sql)) {
    console.log('El esquema no ha cambiado: no hay migración que crear.');
    return;
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/migration.sql`, withRowLevelSecurity(sql));
  console.log(`Creada ${folder}/migration.sql`);
  if (createOnly) return;
  run('npx prisma migrate deploy', env);
  run('npx prisma generate', env);
}

const [command, ...args] = process.argv.slice(2);
try {
  switch (command) {
    case 'up':
      up();
      break;
    case 'down':
      run(`${COMPOSE} down`);
      break;
    case 'reset':
      // `-v` borra también el volumen: solo el de este docker-compose.
      run(`${COMPOSE} down -v`);
      up();
      break;
    case 'migrate':
      migrate(args);
      break;
    default:
      throw new Error('Usa: up, down, reset o migrate');
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
