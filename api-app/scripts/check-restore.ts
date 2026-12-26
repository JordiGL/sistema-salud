// Comprueba que una copia de seguridad se recupera entera: crea dos bases vacías, llena una con
// datos ficticios, hace la copia, la restaura en la otra y compara todas las tablas.
// Uso (desde api-app, con la base local en marcha):  npm run check:restore
//
// Solo en un Postgres local: crea y borra sus dos bases, y no toca las demás.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { isLocalUrl } from './local-db-guard.js';
import { localValues } from './local-env.js';

const server = process.env.DATABASE_URL ?? localValues().DATABASE_URL;
if (!isLocalUrl(server)) {
  console.error('Esta comprobación solo se hace en una base local.');
  process.exit(1);
}

const suffix = randomBytes(4).toString('hex');
const SOURCE = `check_origen_${suffix}`;
const TARGET = `check_destino_${suffix}`;
const urlOf = (database: string) => {
  const url = new URL(server);
  url.pathname = `/${database}`;
  return url.toString();
};
const folder = mkdtempSync(join(tmpdir(), 'vitalai-copia-'));
const require = createRequire(import.meta.url);
const tsx = require.resolve('tsx/cli');
const prisma = require.resolve('prisma/build/index.js');

/** Todas las variables puestas aquí: así el .env, si lo hay, no cambia a qué base se conecta. */
const run = (database: string, ...args: string[]) =>
  execFileSync(process.execPath, args, {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      DATABASE_URL: urlOf(database),
      DIRECT_URL: urlOf(database),
      BACKUP_DIR: folder,
      BACKUP_PASSWORD: 'solo-para-esta-prueba',
    },
  });

async function withClient<T>(url: string, use: (client: pg.Client) => T) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await use(client);
  } finally {
    await client.end();
  }
}

// Lo que los datos ficticios no traen: huellas, avisos y módulos.
const EXTRA = `
  INSERT INTO passkeys (id, "userId", "publicKey", counter, transports, "deviceName")
    SELECT 'pk', id, 'clave', 3, '{internal,hybrid}', 'Móvil' FROM "User" LIMIT 1;
  INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, "userId")
    SELECT 'ps', 'https://example.com/x', 'a', 'b', id FROM "User" LIMIT 1;
  INSERT INTO profile_alerts ("profileId", "userId", alerts)
    SELECT "profileId", "userId", true FROM profile_members LIMIT 1;
  INSERT INTO user_modules ("userId", module) SELECT id, 'report' FROM "User" LIMIT 1;`;

/** No van en la copia a propósito: caducan en minutos, o hablan de la propia copia. */
const EPHEMERAL = [
  '_prisma_migrations',
  'login_attempts',
  'device_pairings',
  'backup_state',
];

/** Tabla → sus filas, en un orden fijo. */
const contents = (database: string) =>
  withClient(urlOf(database), async (client) => {
    const { rows } = await client.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY 1`,
    );
    const tables = new Map<string, string[]>();
    for (const { name } of rows) {
      if (EPHEMERAL.includes(name)) continue;
      const result = await client.query<{ row: string }>(
        `SELECT to_jsonb(t)::text AS row FROM "${name}" t ORDER BY 1`,
      );
      tables.set(
        name,
        result.rows.map((r) => r.row),
      );
    }
    return tables;
  });

let failed = false;
try {
  await withClient(server, async (client) => {
    await client.query(`CREATE DATABASE ${SOURCE}`);
    await client.query(`CREATE DATABASE ${TARGET}`);
  });
  for (const database of [SOURCE, TARGET]) {
    run(database, prisma, 'migrate', 'deploy');
  }
  run(SOURCE, tsx, 'scripts/seed.ts');
  await withClient(urlOf(SOURCE), (client) => client.query(EXTRA));

  run(SOURCE, tsx, 'scripts/backup.ts');
  const recorded = await withClient(urlOf(SOURCE), (client) =>
    client.query('SELECT "lastAt" FROM backup_state'),
  );
  if (recorded.rowCount !== 1) {
    failed = true;
    console.error('La copia no ha apuntado su fecha.');
  }
  const [file] = readdirSync(folder);
  run(TARGET, tsx, 'scripts/restore.ts', join(folder, file), '--confirm');

  const [before, after] = [await contents(SOURCE), await contents(TARGET)];
  for (const [table, rows] of before) {
    const same = JSON.stringify(rows) === JSON.stringify(after.get(table));
    // Una tabla vacía no demuestra nada: una nueva tiene que llevar datos de prueba.
    const problem = same ? (rows.length ? '' : 'VACÍA') : 'DISTINTA';
    if (problem) failed = true;
    console.log(`${problem || 'igual'}  ${table} (${rows.length})`);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
  await withClient(server, async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${SOURCE} WITH (FORCE)`);
    await client.query(`DROP DATABASE IF EXISTS ${TARGET} WITH (FORCE)`);
  });
}
if (failed) {
  console.error('La copia no se recupera entera.');
  process.exit(1);
}
console.log('La copia se recupera entera.');
