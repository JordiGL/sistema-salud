import 'server-only';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, getTokenExpiry, getTokenSubject, isTokenValid } from './session-token';

export { SESSION_COOKIE, getTokenExpiry };
export { API_URL } from './api-url';

/** Token de la sesión actual si existe y no ha caducado. */
export async function getSessionToken(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return isTokenValid(token) ? token : null;
}

/** Id de la cuenta con la sesión abierta, o null sin sesión. */
export async function getSessionUserId(): Promise<string | null> {
  const token = await getSessionToken();
  return token ? getTokenSubject(token) : null;
}

export const sessionCookieOptions = (maxAgeSeconds?: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  ...(maxAgeSeconds !== undefined ? { maxAge: maxAgeSeconds } : {}),
});
