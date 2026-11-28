import { NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getTokenExpiry, sessionCookieOptions } from '@/lib/session';

// Hace login contra la API y guarda el JWT en una cookie httpOnly.
export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({}));
  if (typeof username !== 'string' || typeof password !== 'string') {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 });
  }

  const apiResponse = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: username, password }),
    cache: 'no-store',
  }).catch(() => null);

  if (!apiResponse) {
    return NextResponse.json({ message: 'No se puede conectar con la API' }, { status: 502 });
  }
  if (!apiResponse.ok) {
    return NextResponse.json({ message: 'Credenciales incorrectas' }, { status: 401 });
  }

  const { access_token } = await apiResponse.json();
  const exp = getTokenExpiry(access_token);
  const maxAge = exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : undefined;

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, access_token, sessionCookieOptions(maxAge));
  return response;
}
