// Arranca la API con una de las dos bases (MEJORAS-26):
//   npm run start:dev    la ficticia (.env.local)
//   npm run start:real   la real (.env)
// La API lee solo el archivo que indica ENV_FILE: los dos no se mezclan.
import { execSync } from 'node:child_process';
import { connect } from 'node:net';
import { ENV_FILE, localValues } from './local-env.js';

/** Si hay algo escuchando en la dirección de la base. */
function reachable(url: string): Promise<boolean> {
  const { hostname, port } = new URL(url);
  return new Promise((resolve) => {
    const socket = connect(Number(port || 5432), hostname);
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(2000, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

const [mode, ...flags] = process.argv.slice(2);
let env: NodeJS.ProcessEnv;
try {
  if (mode === 'real') {
    console.warn(
      '\n⚠  BASE REAL: lo que hagas cambia datos de salud de verdad.\n',
    );
    env = { ...process.env, ENV_FILE: '.env' };
  } else if (mode === 'local') {
    const values = localValues();
    if (!(await reachable(values.DATABASE_URL))) {
      throw new Error('La base ficticia no responde. Ejecuta: npm run db:up');
    }
    // Sus valores mandan sobre los que ya hubiera en la terminal.
    env = { ...process.env, ...values, ENV_FILE };
    console.log('Base ficticia (.env.local).');
  } else {
    throw new Error('Usa: local o real');
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

try {
  execSync(`npx nest start ${flags.join(' ')}`, { stdio: 'inherit', env });
} catch (error) {
  // Al parar con Ctrl+C también llega aquí.
  process.exit((error as { status?: number }).status ?? 0);
}
