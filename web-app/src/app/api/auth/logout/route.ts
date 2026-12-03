import { NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getSessionToken, sessionCookieOptions } from '@/lib/session';

// Anula el token en la API (en todos los dispositivos) y borra la cookie.
export async function POST() {
  const token = await getSessionToken();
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
