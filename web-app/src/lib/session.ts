import 'server-only';
import { cookies } from 'next/headers';

/** Cookie httpOnly donde se guarda el JWT de la API. El JavaScript del navegador no puede leerla. */
export const SESSION_COOKIE = 'session';

/** URL de la API, solo para llamadas desde el servidor. */
export const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/** Fecha de caducidad del JWT (segundos desde 1970), o null si no se puede leer. */
export function getTokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** Token de la sesión actual si existe y no ha caducado. */
export async function getSessionToken(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const exp = getTokenExpiry(token);
  if (exp !== null && Date.now() >= exp * 1000) return null;
  return token;
}

export const sessionCookieOptions = (maxAgeSeconds?: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  ...(maxAgeSeconds !== undefined ? { maxAge: maxAgeSeconds } : {}),
});
