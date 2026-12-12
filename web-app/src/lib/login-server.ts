import 'server-only';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, getTokenExpiry, sessionCookieOptions } from './session';
import { getTokenSubject } from './session-token';
import { createRateLimiter } from './rate-limit';

// Común a las dos formas de entrar (contraseña y huella).

// 5 intentos por minuto y por IP (LOGIN_RATE_LIMIT permite cambiarlo, p. ej. en los tests E2E).
const checkRateLimit = createRateLimiter(Number(process.env.LOGIN_RATE_LIMIT) || 5, 60_000);

const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'desconocida';

/** 429 si esa IP ya ha agotado sus intentos; null si puede seguir. */
export function tooManyAttempts(req: Request) {
  const { allowed, retryAfter } = checkRateLimit(clientIp(req));
  return allowed
    ? null
    : NextResponse.json({ message: 'Demasiados intentos' }, { status: 429, headers: { 'Retry-After': String(retryAfter) } });
}

// La API ve la IP del servidor de la web, no la del usuario: se la pasamos (con una clave
// compartida, para que solo se fíe de nuestra cabecera) y así cuenta los intentos por usuario.
export function apiHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const ip = clientIp(req);
  const secret = process.env.CLIENT_IP_SECRET?.trim();
  if (secret && ip !== 'desconocida') {
    headers['X-Client-IP'] = ip;
    headers['X-Client-IP-Secret'] = secret;
  }
  return headers;
}

/** Respuesta correcta al entrar: el token queda en la cookie httpOnly. */
export function sessionResponse(token: string) {
  const exp = getTokenExpiry(token);
  const maxAge = exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : undefined;
  // userId: la web apunta de qué cuenta es la huella usada en el dispositivo.
  const response = NextResponse.json({ ok: true, userId: getTokenSubject(token) });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  return response;
}
