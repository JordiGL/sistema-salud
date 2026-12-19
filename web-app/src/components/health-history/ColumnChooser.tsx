'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Columns3 } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { useMeasures } from '@/components/measures-provider';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useHiddenColumns } from '@/lib/hidden-columns';
import { isMeasure } from '@/lib/measures';

/** Columnas que se pueden ocultar (la fecha y las acciones siempre salen). */
const GROUPS = [
  {
    title: 'columnsMeasures',
    columns: [
      { key: 'bloodPressure', label: 'bp' },
      { key: 'pulse', label: 'pulse' },
      { key: 'spo2', label: 'spo2' },
      { key: 'ca125', label: 'ca125' },
      { key: 'weight', label: 'weight' },
      { key: 'values', label: 'others' },
    ],
  },
  {
    title: 'columnsDetails',
    columns: [
      { key: 'measurementContext', label: 'context' },
      { key: 'weightLocation', label: 'site' },
      { key: 'notes', label: 'note' },
    ],
  },
] as const;

/**
 * Botón de la cabecera del historial: qué columnas tiene la tabla. En el ordenador abre
 * un desplegable; en el móvil, una hoja desde abajo (MODALES.md).
 */
export function ColumnChooser({ metrics }: { metrics: Metric[] }) {
  const t = useTranslations('History');
  const measures = useMeasures();
  const [hidden, setHidden] = useHiddenColumns();
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  // El desplegable se cierra al pulsar fuera o con Escape (la hoja ya lo hace sola).
  useEffect(() => {
    if (!open || isMobile) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isMobile]);

  // Las de medidas que el perfil no lleva no se ofrecen; «otras», solo si hay datos.
  const hasExtraValues = metrics.some((m) => m.values && Object.keys(m.values).length > 0);
  const available = (key: string) => {
    if (key === 'values') return hasExtraValues;
    const measure = key === 'weightLocation' ? 'weight' : key;
    return !isMeasure(measure) || measures.includes(measure);
  };
  const groups = GROUPS.map((g) => ({ ...g, columns: g.columns.filter((c) => available(c.key)) }));
  const someHidden = groups.some((g) => g.columns.some((c) => hidden.includes(c.key)));
  const toggle = (key: string) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]);

  // La misma lista en el desplegable y en la hoja; en la hoja, filas más altas para el dedo.
  const list = (row: string) => (
    <>
      {groups.map((group) => (
        <div key={group.title} role="group" aria-labelledby={`columns-${group.title}`}>
          <p id={`columns-${group.title}`} className="px-2.5 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
            {t(group.title)}
          </p>
          {group.columns.map(({ key, label }) => {
            const shown = !hidden.includes(key);
            return (
              <label key={key} className={`flex ${row} cursor-pointer items-center justify-between rounded-md px-2.5 text-sm font-medium hover:bg-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${shown ? '' : 'text-muted-foreground'}`}>
                {t(`cols.${label}`)}
                <input type="checkbox" className="sr-only" checked={shown} onChange={() => toggle(key)} />
                {shown && <Check size={16} aria-hidden className="text-metric-stable" />}
              </label>
            );
          })}
        </div>
      ))}
    </>
  );

  return (
    // Al salir del desplegable con el tabulador, se cierra.
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (!isMobile && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className="relative">
        <Button
          ref={trigger}
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup={isMobile ? 'dialog' : undefined}
          aria-label={t('columns')}
          title={t('columns')}
          className={`h-10 w-10 rounded-lg border border-border transition-all ${open ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
        >
          <Columns3 size={16} aria-hidden />
        </Button>
        {someHidden && (
          <span aria-hidden data-testid="columns-hidden" className="pointer-events-none absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-card bg-primary" />
        )}
      </div>
      {open && !isMobile && (
        <div
          role="group"
          aria-label={t('columns')}
          className="absolute right-0 top-full z-30 mt-2 w-56 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg animate-in fade-in duration-200"
        >
          {list('h-9')}
          <div className="-mx-1.5 mt-1.5 flex justify-end border-t border-border px-1.5 pt-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={() => setHidden([])}>
              {t('columnsShowAll')}
            </Button>
          </div>
        </div>
      )}
      {isMobile && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" aria-describedby={undefined} className="flex max-h-[92dvh] flex-col gap-0 rounded-t-2xl bg-card p-0">
            <SheetHeader className="border-b border-border p-4 text-left">
              <SheetTitle>{t('columns')}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3 pb-4">
              {list('h-11')}
              <div className="-mx-3 mt-1.5 flex flex-wrap justify-end gap-2 border-t border-border px-3 pt-3">
                <Button type="button" variant="outline" onClick={() => setHidden([])}>
                  {t('columnsShowAll')}
                </Button>
                <Button type="button" onClick={() => setOpen(false)}>
                  {t('columnsDone')}
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
