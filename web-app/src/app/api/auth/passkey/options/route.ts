import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/session';
import { apiHeaders } from '@/lib/login-server';

// Reto para entrar con la huella (sin sesión).
export async function POST(req: Request) {
  const apiResponse = await fetch(`${API_URL}/auth/passkeys/login/options`, {
    method: 'POST',
    headers: apiHeaders(req),
    cache: 'no-store',
  }).catch(() => null);

  if (!apiResponse) {
    return NextResponse.json({ message: 'No se puede conectar con la API' }, { status: 502 });
  }
  return NextResponse.json(await apiResponse.json().catch(() => ({})), { status: apiResponse.status });
}
