'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ChartOption {
  key: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

// Tocar la cabecera (lupa y filtros) o la lista de un selector no cierra el desplegable.
const KEEPS_OPEN = '[data-chart-header], [data-radix-popper-content-wrapper]';

/** Engranaje junto a la lupa: desplegable con opciones de cómo se dibuja la gráfica. */
export function ChartOptions({ options }: { options: ChartOption[] }) {
  const t = useTranslations('Charts');
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  // Se cierra con el propio engranaje, con Escape o tocando fuera de la cabecera.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Element;
      const sameHeader = target.closest(KEEPS_OPEN);
      if (!container.current?.contains(target) && !sameHeader) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div ref={container} className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t('options')}
        title={t('options')}
        className={`h-10 w-10 shrink-0 rounded-lg border border-border transition-all ${open ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
      >
        <Settings size={16} />
      </Button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-max space-y-2 rounded-xl border border-border bg-card p-2 shadow-xl">
          {options.map(option => (
            // Botón que se queda pulsado, como "Solo fuera de rango" en el historial.
            <button
              key={option.key}
              type="button"
              aria-pressed={option.checked}
              onClick={() => option.onChange(!option.checked)}
              className={`flex h-8 w-full items-center justify-center whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors ${
                option.checked
                  ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'border-border bg-muted/40 text-foreground hover:bg-muted'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
