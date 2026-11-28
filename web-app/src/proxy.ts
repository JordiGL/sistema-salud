import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { LOCALES, DEFAULT_LOCALE, isLocale } from "./config/locales";
import { SESSION_COOKIE, getTokenExpiry, isTokenValid, shouldRenewToken } from "./lib/session-token";

const intlMiddleware = createMiddleware({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
});

const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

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

  // Con la sesiÃ³n iniciada no tiene sentido ver el login: se va a la pÃ¡gina principal.
  const loginMatch = request.nextUrl.pathname.match(/^\/(\w+)\/login\/?$/);
  if (loginMatch && loggedIn) {
    return NextResponse.redirect(new URL(`/${loginMatch[1]}`, request.url));
  }

  // Sin sesión solo se puede ver el login: los datos de salud no son públicos.
  const localeMatch = request.nextUrl.pathname.match(/^\/(\w+)(?:\/|$)/);
  if (!loggedIn && !loginMatch && localeMatch && isLocale(localeMatch[1])) {
    return NextResponse.redirect(new URL(`/${localeMatch[1]}/login`, request.url));
  }

  const response = intlMiddleware(request);

  // RenovaciÃ³n de la sesiÃ³n: si ya ha pasado la mitad de su duraciÃ³n, se cambia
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
  // Ignorar archivos internos de next, imÃ¡genes, etc.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
