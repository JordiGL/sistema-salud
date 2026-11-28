import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, getTokenExpiry, isTokenValid } from './session-token';

export { SESSION_COOKIE, getTokenExpiry };

/** URL de la API, solo para llamadas desde el servidor. */
export const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/** Token de la sesión actual si existe y no ha caducado. */
export async function getSessionToken(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return isTokenValid(token) ? token : null;
}

export const sessionCookieOptions = (maxAgeSeconds?: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  ...(maxAgeSeconds !== undefined ? { maxAge: maxAgeSeconds } : {}),
});
