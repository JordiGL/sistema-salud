import type { HealthEvent, Metric } from '@/types/metrics';
import type { MetricStatuses } from '@/lib/thresholds';
import { overallStatus } from '@/lib/thresholds';
import { isExtraMeasure, type ExtraMeasure } from '@/lib/extra-measures';
import { isCustomKey, type CustomKey } from '@/lib/custom-measures';

export type HistoryPeriod = 'all' | '7d' | '30d' | '90d';
export type HistoryKind = 'all' | 'bloodPressure' | 'pulse' | 'spo2' | 'weight' | 'ca125' | ExtraMeasure | CustomKey | 'events';

export interface HistoryFilters {
  period: HistoryPeriod;
  kind: HistoryKind;
  /** Contexto de la medición ('all' = cualquiera). Los eventos no tienen contexto. */
  context: string;
  /** Tipo de evento ('all' = cualquiera); solo se aplica con kind = 'events'. */
  eventType: string;
  onlyOutOfRange: boolean;
  search: string;
}

export const DEFAULT_HISTORY_FILTERS: HistoryFilters = {
  period: 'all',
  kind: 'all',
  context: 'all',
  eventType: 'all',
  onlyOutOfRange: false,
  search: '',
};

const PERIOD_DAYS: Record<Exclude<HistoryPeriod, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 };

export const isEventItem = (item: Metric | HealthEvent): item is HealthEvent => 'type' in item;

/** Quita acentos y pasa a minúsculas, para buscar "tension" y encontrar "Tensión". */
const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Aplica los filtros del historial a mediciones y eventos. */
export function filterHistory(
  items: (Metric | HealthEvent)[],
  filters: HistoryFilters,
  statuses: Map<string, MetricStatuses>,
  now = Date.now(),
): (Metric | HealthEvent)[] {
  const since = filters.period === 'all' ? null : now - PERIOD_DAYS[filters.period] * 86_400_000;
  const search = normalize(filters.search.trim());

  return items.filter((item) => {
    const event = isEventItem(item);
    const time = new Date(event ? item.date || item.createdAt : item.createdAt).getTime();
    if (since !== null && time < since) return false;

    if (filters.kind === 'events' && !event) return false;
    if (filters.kind !== 'all' && filters.kind !== 'events') {
      if (event) return false;
      const value = isExtraMeasure(filters.kind) || isCustomKey(filters.kind) ? item.values?.[filters.kind] : item[filters.kind];
      if (value === null || value === undefined || value === '') return false;
    }

    // Con "Eventos" se filtra por tipo de evento; con el resto, por contexto (los eventos no tienen).
    if (filters.kind === 'events') {
      if (filters.eventType !== 'all' && event && item.type !== filters.eventType) return false;
    } else if (filters.context !== 'all' && (event || item.measurementContext !== filters.context)) {
      return false;
    }

    // Los eventos no tienen valores: con "solo fuera de rango" no se muestran.
    if (filters.onlyOutOfRange && (event || overallStatus(statuses.get(item.id)) === 'normal')) return false;

    if (search && !normalize(item.notes ?? '').includes(search)) return false;
    return true;
  });
}
