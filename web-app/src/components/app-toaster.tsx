"use client";

import { Toaster } from "sonner";
import { useTheme } from "@/components/theme-provider";
import { useIsMobile } from "@/hooks/useMediaQuery";

/** Avisos (toasts): arriba en escritorio; abajo en móvil para no tapar la cabecera ni el menú. */
export function AppToaster() {
  const { theme } = useTheme();
  const isMobile = useIsMobile();
  return (
    <Toaster
      position={isMobile ? "bottom-center" : "top-center"}
      theme={theme}
      toastOptions={{
        classNames: {
          toast: 'group !bg-popover !border-border text-foreground shadow-lg rounded-xl font-sans text-sm p-4',
          description: 'text-muted-foreground text-xs',
          actionButton: 'bg-primary text-primary-foreground',
          cancelButton: 'bg-muted text-muted-foreground',
          success: '!border-l-4 !border-l-metric-stable',
          error: '!border-l-4 !border-l-metric-alert',
          info: '!border-l-4 !border-l-primary'
        },
      }}
    />
  );
}
