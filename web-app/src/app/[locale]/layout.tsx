import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "../globals.css";
import { getTranslations } from 'next-intl/server';
import { LocaleProvider } from '@/components/locale-provider';
import { isLocale } from '@/config/locales';
import es from '../../../messages/es.json';
import ca from '../../../messages/ca.json';
import { AppToaster } from '@/components/app-toaster';
import { ThemeProvider } from "@/components/theme-provider";
import { SplashScreen } from "@/components/splash-screen";
import { ServiceWorkerRegister } from "@/components/service-worker";

const inter = Inter({ subsets: ["latin"] });

// El manifiesto y la descripción van en el idioma de la página.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "App" });
  return {
    title: "Vital.ai",
    description: t("description"),
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "Vital.ai",
    },
    manifest: `/manifest.webmanifest?lang=${locale}`,
    // Datos de salud: que los buscadores no indexen nada.
    robots: { index: false, follow: false },
  };
}

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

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
  const theme = cookieStore.get("theme")?.value || "light";

  return (
    <html lang={locale} className={theme} suppressHydrationWarning>
      <body className={inter.className}>
        {/* El splash solo se ve la primera vez en cada sesión: este script lo oculta
            antes de pintar si ya se vio (p. ej. al recargar o cambiar de idioma). */}
        <Script
          id="splash-seen"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: "try{if(sessionStorage.getItem('vitalai-splash'))document.documentElement.dataset.splashSeen='1'}catch(e){}",
          }}
        />
        <LocaleProvider initialLocale={isLocale(locale) ? locale : 'es'} messagesByLocale={{ es, ca }}>
          <ThemeProvider defaultTheme={theme}>
            <SplashScreen />
            <ServiceWorkerRegister />
            {children}
            <AppToaster theme={theme as 'light' | 'dark' | 'system'} />
          </ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}