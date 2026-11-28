"use client";

import { Toaster } from "sonner";
import { useIsMobile } from "@/hooks/useMediaQuery";

/** Avisos (toasts): arriba en escritorio; abajo en móvil para no tapar la cabecera ni el menú. */
export function AppToaster({ theme }: { theme: "light" | "dark" | "system" }) {
  const isMobile = useIsMobile();
  return (
    <Toaster
      position={isMobile ? "bottom-center" : "top-center"}
      theme={theme}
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
  );
}
