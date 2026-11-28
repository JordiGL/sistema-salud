'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import type { Locale } from '@/config/locales';
import { APP_TIME_ZONE } from '@/config/time';

const LocaleSwitchContext = createContext<(locale: Locale) => void>(() => {});

/** Cambia el idioma de la app al momento, sin recargar la página. */
export const useSwitchLocale = () => useContext(LocaleSwitchContext);

/** Cambia `/es/...` por `/ca/...` conservando el resto de la dirección. */
export const localizedPath = (pathname: string, locale: Locale) =>
  pathname.replace(/^\/[^/]+(?=\/|$)/, `/${locale}`) || `/${locale}`;

/**
 * Textos de los dos idiomas ya cargados: al cambiar de idioma solo cambian los textos,
 * sin volver a montar la página (se conservan la pantalla, las pestañas y los filtros).
 */
export function LocaleProvider({
  initialLocale,
  messagesByLocale,
  children,
}: {
  initialLocale: Locale;
  messagesByLocale: Record<Locale, AbstractIntlMessages>;
  children: React.ReactNode;
}) {
  const [locale, setLocale] = useState(initialLocale);

  // Si el servidor manda otro idioma (p. ej. al iniciar sesión), se recoge.
  const [serverLocale, setServerLocale] = useState(initialLocale);
  if (serverLocale !== initialLocale) {
    setServerLocale(initialLocale);
    setLocale(initialLocale);
  }

  const switchLocale = useCallback((next: Locale) => {
    setLocale(next);
    document.documentElement.lang = next;
    // Dirección y manifiesto en el nuevo idioma, sin recargar (Next.js sincroniza su router).
    window.history.replaceState(null, '', localizedPath(window.location.pathname, next) + window.location.search);
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', `/manifest.webmanifest?lang=${next}`);
    // Cookie de next-intl: al volver a entrar se abre en este idioma.
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  return (
    <LocaleSwitchContext.Provider value={switchLocale}>
      {/* Zona horaria fija: las fechas se ven igual en el servidor y en el navegador. */}
      <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale]} timeZone={APP_TIME_ZONE}>
        {children}
      </NextIntlClientProvider>
    </LocaleSwitchContext.Provider>
  );
}
