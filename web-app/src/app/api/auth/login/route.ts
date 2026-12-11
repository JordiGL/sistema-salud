import { NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getTokenExpiry, sessionCookieOptions } from '@/lib/session';
import { createRateLimiter } from '@/lib/rate-limit';

// 5 intentos por minuto y por IP (LOGIN_RATE_LIMIT permite cambiarlo, p. ej. en los tests E2E).
const checkRateLimit = createRateLimiter(Number(process.env.LOGIN_RATE_LIMIT) || 5, 60_000);

// La API ve la IP del servidor de la web, no la del usuario: se la pasamos (con una clave
// compartida, para que solo se fíe de nuestra cabecera) y así cuenta los intentos por usuario.
function apiHeaders(ip: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const secret = process.env.CLIENT_IP_SECRET?.trim();
  if (secret && ip !== 'desconocida') {
    headers['X-Client-IP'] = ip;
    headers['X-Client-IP-Secret'] = secret;
  }
  return headers;
}

// Hace login contra la API y guarda el JWT en una cookie httpOnly.
export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'desconocida';
  const { allowed, retryAfter } = checkRateLimit(ip);
  if (!allowed) {
    return NextResponse.json(
      { message: 'Demasiados intentos' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    );
  }

  const { username, password } = await req.json().catch(() => ({}));
  if (typeof username !== 'string' || typeof password !== 'string') {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 });
  }

  const apiResponse = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: apiHeaders(ip),
    body: JSON.stringify({ email: username, password }),
    cache: 'no-store',
  }).catch(() => null);

  if (!apiResponse) {
    return NextResponse.json({ message: 'No se puede conectar con la API' }, { status: 502 });
  }
  if (apiResponse.status === 429) {
    return NextResponse.json({ message: 'Demasiados intentos' }, { status: 429 });
  }
  if (!apiResponse.ok) {
    // La contraseña era la temporal y ha caducado: se dice, para pedir otra.
    const body = await apiResponse.json().catch(() => ({}));
    const message = body.message === 'TEMP_PASSWORD_EXPIRED' ? body.message : 'Credenciales incorrectas';
    return NextResponse.json({ message }, { status: 401 });
  }

  const { access_token } = await apiResponse.json();
  const exp = getTokenExpiry(access_token);
  const maxAge = exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : undefined;

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, access_token, sessionCookieOptions(maxAge));
  return response;
}
