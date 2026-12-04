import type { ReactNode } from 'react';
import type { Metric, MetricsFilters } from '@/types/metrics';
import type { RangeMetric } from '@/types/thresholds';
import type { MetricStatuses } from '@/lib/thresholds';

export type DateRange = NonNullable<MetricsFilters['range']>;
export type TimeOfDay = '24h' | 'am' | 'pm';

export interface ChartSeries {
  /** Clave del punto en la gráfica (p. ej. "pulse" o "systolic_graph"). */
  key: string;
  /** Lee el valor numérico de un registro; null si el registro no tiene este dato. */
  getValue: (m: Metric) => number | null;
  /** Umbral con el que se dibujan las líneas de referencia. */
  thresholdKey?: RangeMetric;
  /** Medida cuyo estado (aviso o alerta) marca sus puntos; por defecto, `thresholdKey`. */
  statusKey?: keyof MetricStatuses;
  /** Clave de traducción dentro de "Charts". */
  labelKey: string;
  color: string;
  stats?: { colorClass?: string; bgClass?: string };
}

export interface MetricChartConfig {
  /** Nombre base de los ficheros exportados. */
  exportName: string;
  icon: ReactNode;
  unit: string;
  series: ChartSeries[];
  /** Filtro de la cabecera: por contexto de medición o por lugar (peso). */
  filterBy: 'context' | 'location';
  /** Rango fijo del eje Y, o una función que lo calcula a partir de todos los valores. */
  yDomain: [number, number] | ((values: number[]) => [number | string, number | string]);
  showAvg?: boolean;
  /** Muestra también el valor del registro más reciente. */
  showLast?: boolean;
  avgDecimals?: number;
  tableColumns: string[];
}

/** Punto de la gráfica: un registro o una media semanal. */
export type ChartPoint = Partial<Metric> & {
  timestamp: number;
  /** Media semanal: lunes de la semana (AAAA-MM-DD) y número de registros. */
  week?: string;
  count?: number;
  [seriesKey: string]: unknown;
};
