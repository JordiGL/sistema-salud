import createMiddleware from "next-intl/middleware";
import { LOCALES, DEFAULT_LOCALE } from "./config/locales";

export default createMiddleware({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
});

export const config = {
  // Ignorar archivos internos de next, imágenes, etc.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
