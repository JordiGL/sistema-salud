import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { Toaster } from 'sonner';
import { ThemeProvider } from "@/components/theme-provider";
import { SplashScreen } from "@/components/splash-screen";
import { ServiceWorkerRegister } from "@/components/service-worker";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Vital.ai",
  description: "App de seguimiento",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Vital.ai",
  },
  manifest: "/manifest.webmanifest",
};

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
  const messages = await getMessages();

  const cookieStore = await cookies();
  const theme = cookieStore.get("theme")?.value || "light";

  return (
    <html lang={locale} className={theme} suppressHydrationWarning>
      <body className={inter.className}>
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider defaultTheme={theme}>
            <SplashScreen />
            <ServiceWorkerRegister />
            {children}
            <Toaster
              position="top-center"
              theme={theme as 'light' | 'dark' | 'system'}
              toastOptions={{
                classNames: {
                  toast: 'group bg-background border-border text-foreground shadow-lg rounded-xl font-sans text-sm p-4',
                  description: 'text-muted-foreground text-xs',
                  actionButton: 'bg-primary text-primary-foreground',
                  cancelButton: 'bg-muted text-muted-foreground',
                  success: 'border-l-4 border-l-slate-700 dark:border-l-slate-300',
                  error: 'border-l-4 border-l-red-500/70',
                  info: 'border-l-4 border-l-blue-500/70'
                },
                style: {
                  background: 'var(--background)',
                  color: 'var(--foreground)',
                  border: '1px solid hsl(var(--border))',
                }
              }}
            />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}