import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { LOCALES, DEFAULT_LOCALE } from "./config/locales";
import { SESSION_COOKIE, isTokenValid } from "./lib/session-token";

const intlMiddleware = createMiddleware({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
});

export default function proxy(request: NextRequest) {
  // Con la sesión iniciada no tiene sentido ver el login: se va a la página principal.
  const loginMatch = request.nextUrl.pathname.match(/^\/(\w+)\/login\/?$/);
  if (loginMatch && isTokenValid(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.redirect(new URL(`/${loginMatch[1]}`, request.url));
  }
  return intlMiddleware(request);
}

export const config = {
  // Ignorar archivos internos de next, imágenes, etc.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
