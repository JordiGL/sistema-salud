// Cálculos de una gráfica, los mismos en la app (MetricChart) y en el informe (ReportChart).
import { bucketTicks, bucketUnit, clockHour, groupByClock, groupByUnit, type BucketUnit } from '@/lib/chart-buckets';
import { dateTicks, isDenseChart, MAX_BARS, movingAverage, TREND_DAYS } from '@/lib/chart-utils';
import { NEVER_ZERO } from '@/lib/report';
import { activeTrend, rangeLevels, weightTrendLimits, type MetricStatuses, type WeightLimits } from '@/lib/thresholds';
import type { Metric } from '@/types/metrics';
import type { Range, ThresholdConfig, TrendRule } from '@/types/thresholds';
import type { Band, ChartPoint, ChartSeries, MetricChartConfig } from './chart-types';

export interface LimitLine {
  y: number;
  level: 'warning' | 'danger';
}

/** Peso: la regla de pérdida y, registro a registro, por debajo de qué valor avisa. */
export function weightLoss(series: ChartSeries[], thresholds: ThresholdConfig, metrics: Metric[]): { rule: TrendRule; limits: Map<string, WeightLimits> } | null {
  if (!series.some(s => s.statusKey === 'weight')) return null;
  const rule = activeTrend(thresholds.weight);
  return rule && { rule, limits: weightTrendLimits(metrics, rule) };
}

/** Un punto por registro, con el valor y el estado de cada serie. */
export function chartPoints(
  metrics: Metric[],
  series: ChartSeries[],
  statuses: Map<string, MetricStatuses>,
  lossLimits?: Map<string, WeightLimits>,
): ChartPoint[] {
  return metrics.map(m => {
    const point: ChartPoint = { ...m, timestamp: new Date(m.createdAt).getTime() };
    for (const s of series) {
      const statusKey = s.statusKey ?? s.thresholdKey;
      point[s.key] = s.getValue(m);
      if (statusKey) point[`${s.key}_status`] = statuses.get(m.id)?.[statusKey];
    }
    const limits = lossLimits?.get(m.id);
    if (limits) {
      point.lossWarning = limits.warning;
      point.lossDanger = limits.danger;
    }
    return point;
  });
}

const levelsOf = (s: ChartSeries, thresholds: ThresholdConfig) =>
  s.levels ?? (s.thresholdKey ? rangeLevels(thresholds[s.thresholdKey]) : null);

/** Límites de aviso y alerta de todas las series, sin repetir valores: si coinciden, queda la alerta. */
export function limitLines(series: ChartSeries[], thresholds: ThresholdConfig): LimitLine[] {
  const lines = new Map<number, 'warning' | 'danger'>();
  for (const s of series) {
    const levels = levelsOf(s, thresholds);
    if (!levels) continue;
    const { warning, danger } = levels;
    for (const v of [warning.min, warning.max]) if (v !== null && !lines.has(v)) lines.set(v, 'warning');
    for (const v of [danger.min, danger.max]) if (v !== null) lines.set(v, 'danger');
  }
  return [...lines.entries()].map(([y, level]) => ({ y, level }));
}

/**
 * Franja «dentro de los límites»: entre los de aviso o, si por un lado no hay, el de alerta.
 * null = sin límites. Solo con una serie: dos franjas se pisarían.
 */
export function limitZone(series: ChartSeries[], thresholds: ThresholdConfig): Range | null {
  const levels = series.length === 1 ? levelsOf(series[0], thresholds) : null;
  if (!levels) return null;
  const min = levels.warning.min ?? levels.danger.min;
  const max = levels.warning.max ?? levels.danger.max;
  return min === null && max === null ? null : { min, max };
}

const HOUR_MS = 3_600_000;
/** Menos de un mes sin medirse nunca corta la línea. */
const MIN_GAP_MS = 30 * 24 * HOUR_MS;
/** Veces el tiempo habitual entre mediciones a partir del cual hay un hueco. */
const GAP_FACTOR = 4;

/** Tiempo máximo entre dos mediciones para unirlas con una línea seguida. Ordenadas por fecha. */
export function usualGap(points: ChartPoint[]): number {
  const gaps = points.slice(1).map((p, i) => p.timestamp - points[i].timestamp).sort((a, b) => a - b);
  // La mediana: un hueco largo no cambia lo que es habitual.
  return Math.max(MIN_GAP_MS, GAP_FACTOR * (gaps[Math.floor(gaps.length / 2)] ?? 0));
}

/** Numera los tramos de la línea según la forma de la gráfica: fuera del tramo no se une nada. */
export function withSegments(points: ChartPoint[], { form, joinWithinHours = 0 }: Pick<MetricChartConfig, 'form' | 'joinWithinHours'>): ChartPoint[] {
  const gap = usualGap(points);
  const limit = form === 'lab' ? Infinity : form === 'points' ? joinWithinHours * HOUR_MS : gap;
  const trendLimit = form === 'lab' ? Infinity : gap;
  let segment = 0;
  let trendSegment = 0;
  return points.map((point, i) => {
    const wait = i === 0 ? 0 : point.timestamp - points[i - 1].timestamp;
    // Con 0 no se une nada, ni dos mediciones del mismo instante.
    if (i > 0 && (limit === 0 || wait > limit)) segment++;
    if (wait > trendLimit) trendSegment++;
    return { ...point, segment, trendSegment };
  });
}

/** Añade a cada punto la media de los días de alrededor, para dibujar la tendencia. */
export function withTrend(points: ChartPoint[], series: ChartSeries[]): ChartPoint[] {
  const averages = series.map(s =>
    movingAverage(points.map(p => ({ timestamp: p.timestamp, value: p[s.key] as number | null })), TREND_DAYS),
  );
  return points.map((point, i) => ({
    ...point,
    ...Object.fromEntries(series.map((s, j) => [`${s.key}_trend`, averages[j][i]])),
  }));
}

/** Si un 0 es un resultado (los análisis) o un hueco (el pulso, el peso). */
export const zeroCounts = (series: ChartSeries[]): boolean =>
  !series.some(s => s.thresholdKey && NEVER_ZERO.includes(s.thresholdKey));

const isOut = (status: unknown) => status === 'warning' || status === 'danger';

/** Un punto por tramo (o por hora del día), con su mínimo, su máximo, su media y cuántas hay fuera de límites. */
export function bandPoints(points: ChartPoint[], { key }: ChartSeries, unit: BucketUnit | 'clock'): ChartPoint[] {
  const measured = points.filter(p => typeof p[key] === 'number' && p[key] > 0);
  const value = (p: ChartPoint) => p[key] as number;
  return (unit === 'clock' ? groupByClock(measured) : groupByUnit(measured, unit)).map(({ start, end, items }) => {
    const low = items.reduce((a, b) => (value(b) < value(a) ? b : a));
    const high = items.reduce((a, b) => (value(b) > value(a) ? b : a));
    const avg = Math.round(items.reduce((sum, p) => sum + value(p), 0) / items.length);
    const band: Band = {
      unit, start, end, avg,
      min: value(low), max: value(high),
      count: items.length,
      out: items.filter(p => isOut(p[`${key}_status`])).length,
      minStatus: low[`${key}_status`] as string | undefined,
      maxStatus: high[`${key}_status`] as string | undefined,
    };
    return { id: String(start), timestamp: (start + end) / 2, [key]: avg, band };
  });
}

/** Lo que se dibuja, ya decidido. `dots`: puntos y su línea; `dense`: puntos tenues y la tendencia. */
export interface ChartPlot {
  mode: 'dots' | 'dense' | 'pressure' | 'band' | 'lab';
  data: ChartPoint[];
  /** Extremos del eje horizontal: instantes o, con `clock`, horas del día. */
  domain: [number, number];
  ticks: number[];
  tickUnit: 'month' | 'day' | 'time' | 'clock';
  /** Todos los días en uno de 24 horas. */
  clock: boolean;
}

/** Aire a los lados de los análisis, para que quepa el número del primero y del último. */
const LAB_MARGIN = 0.06;

/** La forma, según la medida y cuántas mediciones se ven (`points`, con `withSegments`, al menos una). */
export function chartPlot(points: ChartPoint[], { form, series, band }: MetricChartConfig, { mobile, clock = false, ticks: count }: { mobile: boolean; clock?: boolean; ticks: number }): ChartPlot {
  const start = points[0].timestamp;
  const end = points[points.length - 1].timestamp;
  const dense = form !== 'lab' && isDenseChart(points.length, mobile, form === 'pressure' ? MAX_BARS : undefined);

  if (clock) {
    const every = mobile ? 6 : 3;
    const axis = { domain: [0, 24] as [number, number], ticks: Array.from({ length: 24 / every + 1 }, (_, i) => i * every), tickUnit: 'clock' as const, clock };
    if (band && dense) return { mode: 'band', data: bandPoints(points, series[0], 'clock'), ...axis };
    // Cada punto en su tramo: son días distintos y no se unen.
    const data = points.map((p, i) => ({ ...p, timestamp: clockHour(p.timestamp), segment: i })).sort((a, b) => a.timestamp - b.timestamp);
    return { mode: dense ? 'dense' : 'dots', data, ...axis };
  }

  if (band && dense) {
    const data = bandPoints(points, series[0], bucketUnit(start, end, mobile));
    const domain: [number, number] = [data[0].band!.start, data[data.length - 1].band!.end];
    const { ticks, unit } = bucketTicks(...domain, count);
    return { mode: 'band', data, domain, ticks, tickUnit: unit, clock };
  }

  const { ticks, unit } = dateTicks(start, end, count);
  const margin = form === 'lab' ? (end - start) * LAB_MARGIN : 0;
  return {
    mode: form === 'lab' ? 'lab' : form === 'pressure' && !dense ? 'pressure' : dense ? 'dense' : 'dots',
    data: dense ? withTrend(points, series) : points,
    domain: [start - margin, end + margin],
    ticks,
    tickUnit: unit,
    clock,
  };
}

/** Recta donde cae un solo valor respecto a los límites, con aire a los lados. null = sin límites. */
export function valueScale(value: number, zone: Range | null, lines: LimitLine[]): { at: (v: number) => number } | null {
  if (!zone) return null;
  const marks = [value, ...lines.map(l => l.y)];
  const low = Math.min(...marks);
  const high = Math.max(...marks);
  const margin = (high - low || Math.abs(high) || 1) * 0.2;
  // Nada mide menos de 0, y sin límite por abajo la recta empieza ahí.
  const from = low < 0 ? low - margin : zone.min === null ? 0 : Math.max(0, low - margin);
  const to = high + margin;
  return { at: v => (v - from) / (to - from) };
}
