import type { YScale } from '@/lib/chart-utils';
import type { BucketUnit } from '@/lib/chart-buckets';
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

/**
 * Cómo se dibuja una medida (MEJORAS-34):
 * - `line`: una línea, cortada donde pasa mucho más tiempo del habitual sin medirse.
 * - `points`: puntos sueltos sobre la franja de los límites.
 * - `pressure`: una barra por medición, de la segunda serie a la primera.
 * - `lab`: análisis; pocos valores y muy separados, siempre unidos y con su número escrito.
 */
export type ChartForm = 'line' | 'points' | 'pressure' | 'lab';

export interface MetricChartConfig {
  /** Nombre base de los ficheros exportados. */
  exportName: string;
  icon: ReactNode;
  unit: string;
  series: ChartSeries[];
  form: ChartForm;
  /**
   * Con muchas mediciones, una barra por día del mínimo al máximo, en vez de una nube de puntos.
   * `low` marca además el mínimo de cada una: en el oxígeno es lo que importa.
   */
  band?: 'range' | 'low';
  /** Ofrece «Por horas»: todos los días en uno de 24 horas. */
  byHour?: boolean;
  /** Con `points`, se unen las mediciones separadas como mucho estas horas; sin él, ninguna. */
  joinWithinHours?: number;
  /** Filtro de la cabecera: por contexto de medición o por lugar (peso). */
  filterBy: 'context' | 'location';
  /** Cómo se ajusta el eje Y a los datos. */
  yScale: YScale;
  avgDecimals?: number;
}

/** Las mediciones de una hora, un día… resumidas. */
export interface Band {
  unit: BucketUnit | 'clock';
  /** Instantes; con `clock`, las horas del día. */
  start: number;
  end: number;
  min: number;
  max: number;
  avg: number;
  count: number;
  /** Cuántas están fuera de límites. */
  out: number;
  minStatus?: string;
  maxStatus?: string;
}

/** Punto de la gráfica: un registro, con el valor y el estado de cada serie. */
export type ChartPoint = Partial<Metric> & {
  timestamp: number;
  /** Tramo de la línea: solo se unen los puntos del mismo. */
  segment?: number;
  /** Lo mismo para la línea de tendencia. */
  trendSegment?: number;
  /** Si resume varias mediciones, cuáles. El valor de la serie es entonces la media. */
  band?: Band;
  [seriesKey: string]: unknown;
};
