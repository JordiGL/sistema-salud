'use client';

import { useTranslations } from 'next-intl';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Bloques de una pestaña de Ajustes: en pantallas anchas, dos columnas. */
export function SettingsGrid({ narrowFirst, children }: {
  /** La primera columna es una lista corta: 2/5 del ancho. */
  narrowFirst?: boolean;
  children: React.ReactNode;
}) {
  return <div className={`grid items-start gap-4 p-4 sm:p-5 ${narrowFirst ? 'xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'xl:grid-cols-2'}`}>{children}</div>;
}

export function SettingsColumn({ children }: { children: React.ReactNode }) {
  return <div className="min-w-0 space-y-4">{children}</div>;
}

/** Un bloque: icono, título, explicación, su botón (si tiene) y el contenido. */
export function SettingsCard({ icon, title, description, action, compact, children }: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** El botón va al lado aunque al texto le quede poco sitio. */
  compact?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-border p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">{icon}</div>
        <div className={`min-w-0 flex-1 ${compact ? 'basis-28' : 'basis-48'}`}>
          <h3 className="font-semibold">{title}</h3>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {/* Si no cabe al lado del texto, baja a su propia fila y se queda a la derecha. */}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Caja con las opciones de un bloque, una por fila. */
export function SettingsRows({ children }: { children: React.ReactNode }) {
  return <div className="divide-y divide-border rounded-xl border border-border bg-muted/30">{children}</div>;
}

/** Fila con un número que se cambia con los botones − y +. */
export function StepperRow({ label, value, min, max, step = 1, format = String, disabled, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const t = useTranslations('Settings');
  // Al siguiente múltiplo del salto, sin salirse de los límites.
  const move = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <span className="min-w-0 flex-1 basis-40 text-sm font-medium">{label}</span>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Button type="button" variant="outline" size="icon" className="h-9 w-9" disabled={disabled || value <= min} aria-label={t('less', { name: label })} onClick={() => move((Math.ceil(value / step) - 1) * step)}>
          <Minus size={16} />
        </Button>
        <output className="w-20 text-center text-sm font-semibold tabular-nums">{format(value)}</output>
        <Button type="button" variant="outline" size="icon" className="h-9 w-9" disabled={disabled || value >= max} aria-label={t('more', { name: label })} onClick={() => move((Math.floor(value / step) + 1) * step)}>
          <Plus size={16} />
        </Button>
      </div>
    </div>
  );
}
