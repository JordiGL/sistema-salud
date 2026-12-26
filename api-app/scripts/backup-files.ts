// Cifrado de las copias de seguridad y limpieza de las antiguas. Sin dependencias.
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'node:crypto';

const MAGIC = Buffer.from('VITALBK1');
const SALT = 16;
const IV = 12;
const TAG = 16;
const HEADER = MAGIC.length + SALT + IV + TAG;

/** AES-256-GCM con clave derivada de la contraseña (scrypt). */
export function encryptBackup(text: string, password: string): Buffer {
  const salt = randomBytes(SALT);
  const iv = randomBytes(IV);
  const cipher = createCipheriv(
    'aes-256-gcm',
    scryptSync(password, salt, 32),
    iv,
  );
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), data]);
}

/** Lanza un error si la contraseña no es la buena o el archivo está dañado. */
export function decryptBackup(file: Buffer, password: string): string {
  if (file.length < HEADER || !file.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('El archivo no es una copia cifrada de Vital.ai.');
  }
  let at = MAGIC.length;
  const take = (n: number) => file.subarray(at, (at += n));
  const salt = take(SALT);
  const iv = take(IV);
  const tag = take(TAG);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    scryptSync(password, salt, 32),
    iv,
  );
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([
      decipher.update(file.subarray(at)),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Contraseña incorrecta o archivo dañado.');
  }
}

const NAME = /^vitalai-(\d{4}-\d{2}-\d{2})T[\d-]+Z\.json\.enc$/;

export const backupName = (date: Date) =>
  `vitalai-${date.toISOString().replace(/[:.]/g, '-')}.json.enc`;

/**
 * Qué copias sobran: de los últimos 30 días se guarda la última de cada día; de las más
 * antiguas, la última de cada mes. Solo mira archivos con el nombre de las copias.
 */
export function backupsToDelete(
  names: string[],
  now: Date,
  days = 30,
): string[] {
  const limit = new Date(now.getTime() - days * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const kept = new Set<string>();
  return names
    .filter((name) => NAME.test(name))
    .sort()
    .reverse()
    .filter((name) => {
      const day = NAME.exec(name)![1];
      const slot = day >= limit ? day : day.slice(0, 7);
      if (kept.has(slot)) return true;
      kept.add(slot);
      return false;
    });
}
