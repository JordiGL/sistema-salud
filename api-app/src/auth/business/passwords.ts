import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcrypt';

/** Las contraseñas temporales caducan si no se usan en este tiempo. */
export const TEMP_PASSWORD_DAYS = 7;
export const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_COST = 10;

// Sin caracteres que se confunden al dictarla o copiarla a mano (0/o, 1/l/i).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Contraseña temporal aleatoria, en grupos de cuatro para leerla mejor (p. ej. "k7mx-2qra-9pfd"). */
export function generateTemporaryPassword(): string {
  const groups = Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
      '',
    ),
  );
  return groups.join('-');
}

export function temporaryPasswordExpiry(now = new Date()): Date {
  return new Date(now.getTime() + TEMP_PASSWORD_DAYS * 86_400_000);
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}
