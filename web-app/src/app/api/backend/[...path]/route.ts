import { NextRequest, NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getSessionToken, sessionCookieOptions } from '@/lib/session';

// Lo único que el navegador puede pedir a la API. En particular, nunca `auth/*`: la renovación
// devuelve el token en la respuesta, y la cookie es httpOnly justo para que ningún script lo lea.
const ALLOWED = new Set(['profiles', 'notifications', 'admin', 'me']);

/**
 * De `auth/*` solo la gestión de las huellas propias. Nunca `auth/passkeys/login`, que
 * devuelve un token: entrar va por /api/auth/passkey.
 */
function isPasskeyManagement(method: string, path: string[]) {
  const [first, second, third, fourth, ...rest] = path;
  if (first !== 'auth' || second !== 'passkeys' || rest.length) return false;
  if (third === undefined) return method === 'GET';
  if (third === 'register') return fourth === undefined || fourth === 'options';
  return method === 'DELETE' && fourth === undefined;
}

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
  // Lista exacta (la API no distingue mayúsculas) y sin '..', que saltaría a otra ruta.
  // De `me` solo la cuenta: el cambio de contraseña devuelve un token y va por /api/auth/password.
  const blocked = path[0] === 'me' && path.length > 1;
  const allowed = ALLOWED.has(path[0]) || isPasskeyManagement(req.method, path);
  if (!allowed || blocked || path.some((segment) => segment === '.' || segment === '..')) {
    return NextResponse.json({ message: 'No encontrado' }, { status: 404 });
  }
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
