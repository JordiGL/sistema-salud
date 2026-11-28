import { NextRequest, NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getSessionToken, sessionCookieOptions } from '@/lib/session';

// Intermediario entre el navegador y la API: reenvía la petición añadiendo
// el JWT de la cookie httpOnly como cabecera Authorization.
async function forward(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  // Las peticiones que modifican datos solo se aceptan desde la propia web.
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && origin !== req.nextUrl.origin) {
      return NextResponse.json({ message: 'Origen no permitido' }, { status: 403 });
    }
  }

  const { path } = await params;
  const target = `${API_URL}/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const token = await getSessionToken();

  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const apiResponse = await fetch(target, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.text(),
    cache: 'no-store',
  }).catch(() => null);

  if (!apiResponse) {
    return NextResponse.json({ message: 'No se puede conectar con la API' }, { status: 502 });
  }

  const body = apiResponse.status === 204 ? null : await apiResponse.text();
  const response = new NextResponse(body, {
    status: apiResponse.status,
    headers: { 'Content-Type': apiResponse.headers.get('Content-Type') ?? 'application/json' },
  });

  // Token caducado o inválido: se borra la cookie.
  if (apiResponse.status === 401) {
    response.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  }
  return response;
}

export { forward as GET, forward as POST, forward as PATCH, forward as PUT, forward as DELETE };
