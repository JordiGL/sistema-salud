import { NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getSessionToken, sessionCookieOptions } from '@/lib/session';

// Anula el token en la API (en todos los dispositivos) y borra la cookie. Con
// `scope: "device"` (la pantalla de bloqueo) solo se borra la cookie de este dispositivo: es
// httpOnly, así que sin ella aquí no queda ninguna forma de usar la sesión.
export async function POST(req: Request) {
  const { scope } = await req.json().catch(() => ({}));
  const token = scope === 'device' ? null : await getSessionToken();
  if (token) {
    // Si la API no responde, la cookie se borra igualmente.
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }).catch(() => null);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  return response;
}
