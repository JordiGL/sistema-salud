// Lee y comprueba `.env.local`, la configuración de la base ficticia (MEJORAS-26).
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { isLocalUrl } from './local-db-guard.js';

export const ENV_FILE = '.env.local';

/** Sus variables. Lanza si falta o si apunta fuera: nunca se pasa a la base real en silencio. */
export function localValues(file = ENV_FILE): Record<string, string> {
  if (!existsSync(file)) {
    throw new Error(`Falta ${file}. Crea la base ficticia con: npm run db:up`);
  }
  const values = parseEnv(readFileSync(file, 'utf8')) as Record<string, string>;
  if (!isLocalUrl(values.DATABASE_URL) || !isLocalUrl(values.DIRECT_URL)) {
    throw new Error(
      `${file} no apunta a una base local: no se hace nada. Bórralo y ejecuta npm run db:up.`,
    );
  }
  return values;
}
