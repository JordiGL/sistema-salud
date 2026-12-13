import { NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { LOCALES, DEFAULT_LOCALE, isLocale } from "./config/locales";
import { SESSION_COOKIE, getTokenExpiry, isTokenValid, shouldRenewToken } from "./lib/session-token";
import { PROFILE_COOKIE, PROFILE_PARAM } from "./lib/profile-choice";
import { API_URL } from "./lib/api-url";

const intlMiddleware = createMiddleware({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
});

/** Pide a la API un token nuevo a partir del actual. null si no se puede. */
async function renewToken(token: string): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const { access_token } = await response.json();
    return typeof access_token === "string" ? access_token : null;
  } catch {
    return null;
  }
}

export default async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const loggedIn = isTokenValid(token);

  // Con la sesión iniciada no tiene sentido ver el login: se va a la página principal.
  const loginMatch = request.nextUrl.pathname.match(/^\/(\w+)\/login\/?$/);
  if (loginMatch && loggedIn) {
    return NextResponse.redirect(new URL(`/${loginMatch[1]}`, request.url));
  }

  // Sin sesión solo se puede ver el login: los datos de salud no son públicos.
  const localeMatch = request.nextUrl.pathname.match(/^\/(\w+)(?:\/|$)/);
  if (!loggedIn && !loginMatch && localeMatch && isLocale(localeMatch[1])) {
    return NextResponse.redirect(new URL(`/${localeMatch[1]}/login`, request.url));
  }

  // Catalán por defecto aunque el navegador esté en otro idioma: solo cuentan la dirección
  // (/es, /ca) y el idioma que se haya elegido antes (cookie de next-intl).
  const headers = new Headers(request.headers);
  headers.delete('accept-language');
  // Página principal sin perfil (así se abre la app instalada): directo al último perfil abierto
  // en este dispositivo. Sin esto, la página pediría los datos, vería que falta el perfil en la
  // dirección y recargaría entera (con varios perfiles). Si ya no es accesible, la página elige otro.
  const remembered = request.cookies.get(PROFILE_COOKIE)?.value;
  if (
    loggedIn &&
    remembered &&
    localeMatch &&
    isLocale(localeMatch[1]) &&
    /^\/\w+\/?$/.test(request.nextUrl.pathname) &&
    !request.nextUrl.searchParams.has(PROFILE_PARAM)
  ) {
    const url = request.nextUrl.clone();
    url.searchParams.set(PROFILE_PARAM, remembered);
    return NextResponse.redirect(url);
  }

  const response = intlMiddleware(new NextRequest(request, { headers }));

  // Renovación de la sesión: si ya ha pasado la mitad de su duración, se cambia
  // por un token nuevo para que no caduque mientras se usa la app.
  if (loggedIn && shouldRenewToken(token)) {
    const renewed = await renewToken(token);
    const exp = renewed ? getTokenExpiry(renewed) : null;
    if (renewed && exp) {
      response.cookies.set(SESSION_COOKIE, renewed, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.max(0, exp - Math.floor(Date.now() / 1000)),
      });
    }
  }

  return response;
}

export const config = {
  // Ignorar archivos internos de next, imágenes, etc.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
