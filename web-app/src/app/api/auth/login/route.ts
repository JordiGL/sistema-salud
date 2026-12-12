import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/session';
import { apiHeaders, sessionResponse, tooManyAttempts } from '@/lib/login-server';

// Hace login contra la API y guarda el JWT en una cookie httpOnly.
export async function POST(req: Request) {
  const limited = tooManyAttempts(req);
  if (limited) return limited;

  const { username, password } = await req.json().catch(() => ({}));
  if (typeof username !== 'string' || typeof password !== 'string') {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 });
  }

  const apiResponse = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: apiHeaders(req),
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
  return sessionResponse(access_token);
}
