import { NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getSessionToken, getTokenExpiry, sessionCookieOptions } from '@/lib/session';

// Cambia la contraseña en la API. La API cierra las demás sesiones y devuelve un token
// nuevo para este dispositivo, que se guarda en la cookie httpOnly (nunca llega al navegador).
export async function POST(req: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'UNAUTHORIZED' }, { status: 401 });

  const { currentPassword, newPassword } = await req.json().catch(() => ({}));
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 });
  }

  const apiResponse = await fetch(`${API_URL}/me/password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ currentPassword, newPassword }),
    cache: 'no-store',
  }).catch(() => null);

  if (!apiResponse) {
    return NextResponse.json({ message: 'No se puede conectar con la API' }, { status: 502 });
  }
  if (!apiResponse.ok) {
    // WRONG_PASSWORD, PASSWORD_TOO_SHORT...: la web muestra el texto que corresponde.
    const body = await apiResponse.json().catch(() => ({}));
    return NextResponse.json({ message: body.message ?? 'Error' }, { status: apiResponse.status });
  }

  const { access_token } = await apiResponse.json();
  const exp = getTokenExpiry(access_token);
  const maxAge = exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : undefined;
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, access_token, sessionCookieOptions(maxAge));
  return response;
}
