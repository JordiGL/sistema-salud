import type { YScale } from '@/lib/chart-utils';
import type { ReactNode } from 'react';
import type { Metric, MetricsFilters } from '@/types/metrics';
import type { LevelRanges, RangeMetric } from '@/types/thresholds';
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
  /** Texto propio, en vez de la traducción (medidas propias, que el usuario nombra). */
  label?: string;
  /** Límites de aviso y alerta propios, cuando no están en los umbrales del perfil (medidas propias). */
  levels?: LevelRanges;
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
  /** Cómo se ajusta el eje Y a los datos. */
  yScale: YScale;
  showAvg?: boolean;
  avgDecimals?: number;
  tableColumns: string[];
}

/** Punto de la gráfica: un registro, con el valor y el estado de cada serie. */
export type ChartPoint = Partial<Metric> & {
  timestamp: number;
  [seriesKey: string]: unknown;
};
