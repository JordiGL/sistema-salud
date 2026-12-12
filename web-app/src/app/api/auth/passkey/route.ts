import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/session';
import { apiHeaders, sessionResponse, tooManyAttempts } from '@/lib/login-server';

// Entra con la huella: la API comprueba la firma y el token queda en la cookie httpOnly.
export async function POST(req: Request) {
  const limited = tooManyAttempts(req);
  if (limited) return limited;

  const { challengeToken, response } = await req.json().catch(() => ({}));
  if (typeof challengeToken !== 'string' || typeof response !== 'object' || response === null) {
    return NextResponse.json({ message: 'Datos inválidos' }, { status: 400 });
  }

  const apiResponse = await fetch(`${API_URL}/auth/passkeys/login`, {
    method: 'POST',
    headers: apiHeaders(req),
    body: JSON.stringify({ challengeToken, response }),
    cache: 'no-store',
  }).catch(() => null);

  if (!apiResponse) {
    return NextResponse.json({ message: 'No se puede conectar con la API' }, { status: 502 });
  }
  if (!apiResponse.ok) {
    const status = apiResponse.status === 429 ? 429 : 401;
    return NextResponse.json({ message: 'PASSKEY_REJECTED' }, { status });
  }
  const { access_token } = await apiResponse.json();
  return sessionResponse(access_token);
}
