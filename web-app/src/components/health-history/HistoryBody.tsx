'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { LayoutList, SearchX } from 'lucide-react';
import type { HealthEvent, Metric } from '@/types/metrics';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import { DEFAULT_HISTORY_FILTERS, filterHistory } from '@/lib/history-filter';
import { Collapse } from '@/components/ui/collapse';
import { HistoryFiltersBar } from './HistoryFiltersBar';
import { HistoryGridView } from './HistoryGridView';
import { HistoryTableView } from './HistoryTableView';
import type { DataChange } from '@/types/metrics';

/** Cuerpo del historial: filtros y la vista (tabla o tarjetas) con lo que pasa el filtro. */
export function HistoryBody({
  metrics,
  events,
  viewMode,
  showFilters,
  onCountChange,
  count,
  onRefresh,
}: {
  metrics: Metric[];
  events: HealthEvent[];
  viewMode: 'grid' | 'table';
  /** Filtros ocultos: se ve todo, pero se conservan para cuando se vuelvan a abrir. */
  showFilters: boolean;
  /** Cuántos registros pasan el filtro, para el contador de la cabecera. */
  onCountChange: (shown: number) => void;
  /** Contador de la cabecera, para repetirlo en la celda de la fecha de la tabla. */
  count?: ReactNode;
  onRefresh: (change?: DataChange) => void;
}) {
  const t = useTranslations();
  const { statuses } = useThresholds();
  const [filters, setFilters] = useState(DEFAULT_HISTORY_FILTERS);

  const applied = showFilters ? filters : DEFAULT_HISTORY_FILTERS;
  const filtered = useMemo(
    () => filterHistory([...metrics, ...events], applied, statuses),
    [metrics, events, applied, statuses],
  );
  // Clave para volver a la primera página al cambiar los filtros.
  const filterKey = JSON.stringify(applied);

  useEffect(() => onCountChange(filtered.length), [filtered.length, onCountChange]);

  if (metrics.length === 0 && events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
        <div className="p-4 rounded-md bg-muted mb-4 opacity-50">
          <LayoutList size={32} />
        </div>
        <p className="font-medium">{t('Dashboard.noRecords')}</p>
      </div>
    );
  }

  return (
    <>
      <Collapse open={showFilters}>
        <HistoryFiltersBar filters={filters} onChange={setFilters} />
      </Collapse>
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <SearchX size={28} className="mb-3 opacity-60" />
          <p className="font-medium text-sm">{t('HistoryFilters.noResults')}</p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="p-3 sm:p-6 bg-muted/10 animate-in fade-in duration-200">
          <HistoryGridView key={filterKey} data={filtered} onRefresh={onRefresh} />
        </div>
      ) : (
        <div className="animate-in fade-in duration-200">
          <HistoryTableView key={filterKey} count={count} data={filtered} allData={metrics} onRefresh={onRefresh} />
        </div>
      )}
    </>
  );
}
