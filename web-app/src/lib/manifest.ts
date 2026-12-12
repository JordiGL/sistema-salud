import type { MetadataRoute } from 'next';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/config/locales';
import { NEW_ENTRY_PARAM, SECTION_PARAM, sectionValue } from '@/lib/section';
import es from '../../messages/es.json';
import ca from '../../messages/ca.json';

const MESSAGES: Record<Locale, { App: { description: string; shortcutNew: string; shortcutCharts: string } }> = { es, ca };

/** Manifiesto de la app instalable, en el idioma de la página desde la que se instala (?lang=). */
export function buildManifest(lang: string | null): MetadataRoute.Manifest {
  const locale: Locale = isLocale(lang ?? undefined) ? (lang as Locale) : DEFAULT_LOCALE;
  return {
    id: '/',
    name: 'Vital.ai',
    short_name: 'Vital.ai',
    description: MESSAGES[locale].App.description,
    lang: locale,
    // Al abrirla, en el mismo idioma con el que se instaló.
    start_url: `/${locale}`,
    scope: '/',
    // Al mantener pulsado el icono: directo al formulario o a las gráficas.
    shortcuts: [
      { name: MESSAGES[locale].App.shortcutNew, url: `/${locale}?${NEW_ENTRY_PARAM}=1`, icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: MESSAGES[locale].App.shortcutCharts, url: `/${locale}?${SECTION_PARAM}=${sectionValue('bp')}`, icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    ],
    display: 'standalone',
    // Mismo fondo que el icono y que el splash de la web (splash-screen.tsx).
    background_color: '#020617',
    theme_color: '#020617',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
