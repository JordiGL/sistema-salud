'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import type { TimeOfDay } from './chart-types';

export interface ChartOption {
  key: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Un tipo de evento que se puede mostrar u ocultar en la gráfica. */
export interface ChartEventType {
  type: string;
  label: string;
  color: string;
  shown: boolean;
  onChange: (shown: boolean) => void;
}

export interface PanelFilters {
  timeOfDay: TimeOfDay;
  setTimeOfDay: (value: TimeOfDay) => void;
  filterValue: string;
  setFilterValue: (value: string) => void;
  filterOptions: string[];
}

const GROUP_TITLE = 'text-[10px] font-bold uppercase tracking-wider text-muted-foreground';

/*
 * Según el ancho de la cabecera (contenedor `chart`), cada filtro está a la vista junto al
 * periodo o dentro del botón: al estrecharse entra primero el contexto y luego el momento.
 */

/** Todo el día, mañana o tarde. */
export function TimeOfDayTabs({ filters, className = '' }: { filters: PanelFilters; className?: string }) {
  const t = useTranslations('Charts');
  const tFilter = useTranslations('Filters');
  return (
    <Segmented
      label={t('timeOfDay')}
      value={filters.timeOfDay}
      onChange={filters.setTimeOfDay}
      className={`rounded-xl ${className}`}
      optionClassName="px-1 text-[11px] uppercase"
      options={(['24h', 'am', 'pm'] as const).map(value => ({ value, label: tFilter(value) }))}
    />
  );
}

/** Contexto de la medición, o lugar en el peso. */
export function ContextSelect({ filters, byContext, renderFilterValue, className = '' }: {
  filters: PanelFilters;
  byContext: boolean;
  renderFilterValue: (value: string) => string;
  className?: string;
}) {
  const tFilter = useTranslations('Filters');
  const tHistory = useTranslations('History');
  const allLabel = tFilter(byContext ? 'allContexts' : 'allLocations');
  return (
    <Select value={filters.filterValue} onValueChange={filters.setFilterValue}>
      <SelectTrigger
        aria-label={byContext ? tHistory('cols.context') : tFilter('location')}
        className={`h-10 gap-2 whitespace-nowrap rounded-xl border-border bg-background text-xs font-medium ${className}`}
      >
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {filters.filterOptions.map(option => (
          <SelectItem key={option} value={option}>{renderFilterValue(option)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Botón de filtros: los que no caben a la vista y las opciones de dibujo.
 * Cerrarlo no borra nada; un punto avisa de que hay algún filtro puesto.
 */
export function ChartFilters({
  filters,
  byContext,
  renderFilterValue,
  options,
  eventTypes = [],
}: {
  filters: PanelFilters;
  byContext: boolean;
  renderFilterValue: (value: string) => string;
  options: ChartOption[];
  /** Los tipos de evento que hay en la gráfica: cada uno se puede quitar. */
  eventTypes?: ChartEventType[];
}) {
  const t = useTranslations('Charts');
  const tFilter = useTranslations('Filters');
  const tHistory = useTranslations('History');
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const container = useRef<HTMLDivElement>(null);
  const byValue = filters.filterValue !== 'all';
  const filtering = filters.timeOfDay !== '24h' || byValue;
  // El punto solo avisa de filtros que están escondidos dentro del botón.
  const dotHidden = byValue ? '@min-[48rem]/chart:hidden' : '@min-[38rem]/chart:hidden';
  // Con todo a la vista y sin opciones, el botón no tendría nada que ofrecer.
  const buttonHidden = options.length === 0 && eventTypes.length === 0 ? '@min-[48rem]/chart:hidden' : '';

  // Se cierra con su botón, con Escape o tocando fuera (la lista del selector no cuenta).
  useEffect(() => {
    if (!open || isMobile) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Element;
      const inSelect = target.closest('[data-radix-popper-content-wrapper]');
      if (!container.current?.contains(target) && !inSelect) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, isMobile]);

  const reset = () => {
    filters.setTimeOfDay('24h');
    filters.setFilterValue('all');
  };

  // Lo mismo en el desplegable y en la hoja del móvil.
  const panel = (
    <>
      <div className="space-y-1.5 @min-[38rem]/chart:hidden">
        <p className={GROUP_TITLE}>{t('timeOfDay')}</p>
        <TimeOfDayTabs filters={filters} />
      </div>

      <div className="space-y-1.5 @min-[48rem]/chart:hidden">
        <p className={GROUP_TITLE}>{byContext ? tHistory('cols.context') : tFilter('location')}</p>
        <ContextSelect filters={filters} byContext={byContext} renderFilterValue={renderFilterValue} className="w-full" />
      </div>

      {options.length > 0 && (
        <div className="space-y-1.5 border-t border-border pt-3 @min-[48rem]/chart:border-t-0 @min-[48rem]/chart:pt-0">
          <p className={GROUP_TITLE}>{t('inChart')}</p>
          {options.map(option => (
            // Botón que se queda pulsado, como "Solo fuera de rango" en el historial.
            <button
              key={option.key}
              type="button"
              aria-pressed={option.checked}
              onClick={() => option.onChange(!option.checked)}
              className={`flex h-9 w-full items-center justify-center rounded-md border px-3 text-xs font-medium transition-colors ${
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

      {eventTypes.length > 0 && (
        <div className="space-y-1.5 border-t border-border pt-3">
          <p className={GROUP_TITLE}>{t('eventTypes')}</p>
          {eventTypes.map(({ type, label, color, shown, onChange }) => (
            <button
              key={type}
              type="button"
              aria-pressed={shown}
              onClick={() => onChange(!shown)}
              className={`flex h-9 w-full items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors ${
                shown ? 'border-border bg-background text-foreground hover:bg-muted' : 'border-border bg-muted/40 text-muted-foreground line-through hover:bg-muted'
              }`}
            >
              <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: color, opacity: shown ? 1 : 0.4 }} />
              <span className="min-w-0 flex-1 truncate text-left">{label}</span>
              {shown && <Check size={14} aria-hidden />}
            </button>
          ))}
        </div>
      )}

    </>
  );

  return (
    <div ref={container} className={`relative shrink-0 ${buttonHidden}`}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t('options')}
        title={t('options')}
        className={`h-10 w-10 rounded-lg border border-border transition-all ${open ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
      >
        <SlidersHorizontal size={16} />
      </Button>
      {filtering && (
        <span data-testid="filtering-dot" aria-hidden className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card ${dotHidden}`} />
      )}

      {open && !isMobile && (
        <div className="absolute right-0 top-full z-30 mt-2 w-64 space-y-3 rounded-xl border border-border bg-card p-3 shadow-xl">
          {panel}
          <button
            type="button"
            onClick={reset}
            disabled={!filtering}
            className="w-full text-center text-xs font-semibold text-muted-foreground underline hover:text-foreground disabled:no-underline disabled:opacity-40"
          >
            {t('reset')}
          </button>
        </div>
      )}
      {/* En el móvil, una hoja desde abajo (MODALES.md): el desplegable taparía media gráfica. */}
      {isMobile && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" aria-describedby={undefined} className="flex max-h-[92dvh] flex-col gap-0 rounded-t-2xl bg-card p-0">
            <SheetHeader className="border-b border-border p-4 text-left">
              <SheetTitle>{t('options')}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4">
              {panel}
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border p-3 pb-4">
              <Button type="button" variant="outline" onClick={reset} disabled={!filtering}>
                {t('reset')}
              </Button>
              <Button type="button" onClick={() => setOpen(false)}>
                {tHistory('columnsDone')}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
