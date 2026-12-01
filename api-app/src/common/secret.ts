import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Compara dos claves en tiempo constante (sobre el hash, para que la longitud no importe). */
export function secretsMatch(provided: string, expected: string): boolean {
  return provided !== '' && timingSafeEqual(digest(provided), digest(expected));
}
