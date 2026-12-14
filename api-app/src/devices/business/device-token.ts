import { createHash, randomBytes } from 'node:crypto';

/** Token de una base. Largo y aleatorio: basta con guardar su SHA-256. */
export const newDeviceToken = () =>
  `vtl_${randomBytes(32).toString('base64url')}`;

export const hashDeviceToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');
