import { NextRequest, NextResponse } from 'next/server';
import { API_URL, SESSION_COOKIE, getSessionToken, sessionCookieOptions } from '@/lib/session';
import { DEFAULT_LOCALE, isLocale } from '@/config/locales';

/**
 * La API ha rechazado la sesión al pintar una página (token anulado desde otro dispositivo).
 * Una página no puede borrar cookies y, si la cookie se quedase, el login redirigiría de
 * vuelta sin fin: se borra aquí y se va al login.
 */
export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get('locale') ?? '';
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE;

  // Solo se borra si la API rechaza de verdad el token (un enlace ajeno no cierra la sesión).
  const token = await getSessionToken();
  const check = token
    ? await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }).catch(() => null)
    : null;
  if (check?.ok) return NextResponse.redirect(new URL(`/${locale}`, req.url));

  const response = NextResponse.redirect(new URL(`/${locale}/login`, req.url));
  response.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  return response;
}
