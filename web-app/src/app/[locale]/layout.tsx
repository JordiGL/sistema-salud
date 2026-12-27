import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import "../backgrounds.css";
import "../accents.css";
import "../tones.css";
import { toTone } from "@/config/tone";
import { toAccent } from "@/config/accent";
import { toBackground } from "@/config/background";
import { getTranslations } from 'next-intl/server';
import { LocaleProvider } from '@/components/locale-provider';
import { isLocale, DEFAULT_LOCALE } from '@/config/locales';
import es from '../../../messages/es.json';
import ca from '../../../messages/ca.json';
import { AppToaster } from '@/components/app-toaster';
import { ThemeProvider } from "@/components/theme-provider";
import { SYSTEM_THEME_SCRIPT, THEME_COLORS, toThemePreference } from "@/config/theme";
import { SplashScreen } from "@/components/splash-screen";
import { SPLASH_SCRIPT } from "@/lib/splash-script";
import { ServiceWorkerRegister } from "@/components/service-worker";
import { AppLock } from "@/components/lock/AppLock";
import { LOCK_SCRIPT } from "@/lib/app-lock-script";
import { getSessionUserId } from "@/lib/session";

const inter = Inter({ subsets: ["latin"] });

// El manifiesto y la descripción van en el idioma de la página.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "App" });
  const description = t("description");
  return {
    metadataBase: new URL("https://vitalai.cat"),
    title: "Vitalai",
    description,
    // Lo que se ve al compartir el enlace (WhatsApp, Telegram, correo…).
    openGraph: {
      type: "website",
      siteName: "Vitalai",
      title: "Vitalai",
      description,
      locale: locale === "es" ? "es_ES" : "ca_ES",
      images: [{ url: "/og.png", width: 1200, height: 1200, alt: "Vitalai" }],
    },
    twitter: { card: "summary", title: "Vitalai", description, images: ["/og.png"] },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "Vitalai",
    },
    manifest: `/manifest.webmanifest?lang=${locale}`,
    // Datos de salud: que los buscadores no indexen nada.
    robots: { index: false, follow: false },
  };
}

// La barra del sistema sigue el tema elegido en la app, no el del teléfono.
export async function generateViewport(): Promise<Viewport> {
  const cookieStore = await cookies();
  const theme = toThemePreference(cookieStore.get("theme")?.value);
  const colors = THEME_COLORS[toTone(cookieStore.get("tone")?.value)];
  return {
    themeColor:
      theme === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: colors.light },
            { media: "(prefers-color-scheme: dark)", color: colors.dark },
          ]
        : colors[theme],
    width: "device-width",
    initialScale: 1,
    // Al salir el teclado en Android, la página mide lo que queda a la vista: las ventanas se recolocan encima.
    interactiveWidget: "resizes-content",
  };
}

// En Next.js 15+ params es una Promise
import { cookies } from 'next/headers';

export default async function RootLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const cookieStore = await cookies();
  const theme = toThemePreference(cookieStore.get("theme")?.value);
  const background = toBackground(cookieStore.get("background")?.value);
  const accent = toAccent(cookieStore.get("accent")?.value);
  const tone = toTone(cookieStore.get("tone")?.value);
  // La huella activada en el dispositivo es de cada cuenta: el bloqueo necesita saber cuál es.
  const userId = (await getSessionUserId()) ?? undefined;

  return (
    <html lang={locale} className={theme === "system" ? undefined : theme} data-background={background} data-accent={accent} data-tone={tone} data-user={userId} suppressHydrationWarning>
      <body className={inter.className}>
        {/* Antes que nada: con el bloqueo activado, los datos no llegan a verse. */}
        <script dangerouslySetInnerHTML={{ __html: LOCK_SCRIPT }} />
        {theme === "system" && <script dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }} />}
        {/* El splash solo se ve la primera vez en cada sesión: este script lo oculta
            antes de pintar si ya se vio (p. ej. al recargar o cambiar de idioma). */}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
        <LocaleProvider initialLocale={isLocale(locale) ? locale : DEFAULT_LOCALE} messagesByLocale={{ es, ca }}>
          <ThemeProvider defaultTheme={theme} defaultBackground={background} defaultAccent={accent} defaultTone={tone}>
            <SplashScreen />
            <ServiceWorkerRegister />
            {children}
            <AppLock />
            <AppToaster />
          </ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}