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
import { availableColumns, GROUP_ORDER, isColumnHidden, LEGACY_VALUES } from '@/lib/history-columns';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { useMeasureName } from '@/hooks/useMeasureName';

/** Apartados de la lista: los grupos de la tabla y lo que no es de ninguno. La fecha siempre sale. */
const SECTIONS = [...GROUP_ORDER, 'details'] as const;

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

  const measureName = useMeasureName();
  const groupName = useTranslations('OptionLists.measures.groups');
  const { custom } = useCustomMeasures();
  // Las de medidas que el perfil no lleva, o sin datos, no se ofrecen.
  const columns = availableColumns({ measures, custom, data: metrics });
  const groups = SECTIONS.map((id) => ({
    id,
    title: id === 'details' ? t('columnsDetails') : groupName(id),
    columns: columns.filter((c) => c.hideable && (c.group ?? 'details') === id),
  })).filter((g) => g.columns.length > 0);
  const someHidden = columns.some((c) => isColumnHidden(c, hidden));
  const toggle = (column: (typeof columns)[number]) => {
    // La antigua «Otras medidas» oculta se reparte entre sus columnas antes de cambiar una.
    const current = hidden.includes(LEGACY_VALUES)
      ? [...hidden.filter((k) => k !== LEGACY_VALUES), ...columns.filter((c) => c.inValues).map((c) => c.key)]
      : hidden;
    setHidden(current.includes(column.key) ? current.filter((k) => k !== column.key) : [...current, column.key]);
  };

  // La misma lista en el desplegable y en la hoja; en la hoja, filas más altas para el dedo.
  const list = (row: string) => (
    <>
      {groups.map((group) => (
        <div key={group.id} role="group" aria-labelledby={`columns-${group.id}`}>
          <p id={`columns-${group.id}`} className="px-2.5 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
            {group.title}
          </p>
          {group.columns.map((column) => {
            const shown = !isColumnHidden(column, hidden);
            return (
              <label key={column.key} className={`flex ${row} cursor-pointer items-center justify-between rounded-md px-2.5 text-sm font-medium hover:bg-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${shown ? '' : 'text-muted-foreground'}`}>
                {column.label ? t(`cols.${column.label}`) : measureName(column.measure!)}
                <input type="checkbox" className="sr-only" checked={shown} onChange={() => toggle(column)} />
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
          className={`h-10 w-10 rounded-lg border border-border transition-all ${open ? 'bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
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
          <div className="max-h-[60vh] overflow-y-auto overscroll-contain">{list('h-9')}</div>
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
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3">{list('h-11')}</div>
              <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border p-3 pb-4">
                <Button type="button" variant="outline" onClick={() => setHidden([])}>
                  {t('columnsShowAll')}
                </Button>
                <Button type="button" onClick={() => setOpen(false)}>
                  {t('columnsDone')}
                </Button>
              </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
