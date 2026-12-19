import type { Metric } from '@/types/metrics';
import type { AlertType, LevelRanges, Range, ThresholdConfig, TrendRule } from '@/types/thresholds';
import type { HealthStatus } from './health-criteria';
import type { CustomMeasure } from './custom-measures';
import { EXTRA_KEYS, type ExtraMeasure } from './extra-measures';

export interface MetricStatuses extends Record<ExtraMeasure, HealthStatus> {
  systolic: HealthStatus;
  diastolic: HealthStatus;
  pulse: HealthStatus;
  spo2: HealthStatus;
  ca125: HealthStatus;
  weight: HealthStatus;
  /** Las medidas propias, por su clave `custom:<id>`. */
  [custom: `custom:${string}`]: HealthStatus;
}

const NORMAL: MetricStatuses = {
  ...(Object.fromEntries(EXTRA_KEYS.map(k => [k, 'normal'])) as Record<ExtraMeasure, HealthStatus>),
  systolic: 'normal',
  diastolic: 'normal',
  pulse: 'normal',
  spo2: 'normal',
  ca125: 'normal',
  weight: 'normal',
};

const DAY_MS = 24 * 60 * 60 * 1000;

const outside = (value: number, range: Range) =>
  (range.min !== null && value < range.min) || (range.max !== null && value > range.max);

/** Estado de un valor según sus límites de aviso y alerta. */
export function rangeStatus(value: number | null | undefined, levels: LevelRanges): HealthStatus {
  if (value === null || value === undefined || Number.isNaN(value)) return 'normal';
  if (outside(value, levels.danger)) return 'danger';
  if (outside(value, levels.warning)) return 'warning';
  return 'normal';
}

export function worstStatus(statuses: HealthStatus[]): HealthStatus {
  if (statuses.includes('danger')) return 'danger';
  if (statuses.includes('warning')) return 'warning';
  return 'normal';
}

/** Sistólica y diastólica de "120/80", o null. */
export function parseBloodPressure(bp: string | undefined | null): { sys: number; dia: number } | null {
  const parts = bp?.split('/');
  if (!parts || parts.length !== 2) return null;
  const sys = Number(parts[0]);
  const dia = Number(parts[1]);
  return Number.isNaN(sys) || Number.isNaN(dia) ? null : { sys, dia };
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v);

interface Point {
  time: number;
  value: number;
}

/** Los avisos de una medida; sin tipo elegido, solo por límites. */
export type Rule = LevelRanges & { type: AlertType | null; trend: TrendRule };

/** Los límites que avisan: con «Tendencia» no hay ninguno. */
export const rangeLevels = (rule: Rule): LevelRanges | null => (rule.type === 'trend' ? null : rule);

/** La regla de tendencia que avisa, si el tipo la incluye. */
export const activeTrend = (rule: Rule): TrendRule | null => (rule.type === 'trend' || rule.type === 'both' ? rule.trend : null);

/**
 * Valor con el que se compara. Sin días, la medición anterior. Con días, el extremo del periodo
 * (el máximo si se vigila que baje, el mínimo si sube) y, si en él no hay ninguna, la última
 * anterior, para que un cambio no pase sin avisar tras un tiempo sin medirse.
 */
export function referenceValue(time: number, points: Point[], trend: TrendRule): number | null {
  const previous = points.filter(p => p.time < time);
  if (previous.length === 0) return null;
  if (trend.days !== null) {
    const since = time - trend.days * DAY_MS;
    const inPeriod = previous.filter(p => p.time >= since).map(p => p.value);
    if (inPeriod.length > 0) return trend.direction === 'down' ? Math.max(...inPeriod) : Math.min(...inPeriod);
  }
  return previous.reduce((last, p) => (p.time > last.time ? p : last)).value;
}

function trendStatus(value: number, time: number, points: Point[], trend: TrendRule): HealthStatus {
  const reference = referenceValue(time, points, trend);
  if (reference === null || reference <= 0) return 'normal';
  const change = ((value - reference) / reference) * 100;
  const pct = trend.direction === 'up' ? change : -change;
  if (trend.dangerPct !== null && pct > trend.dangerPct) return 'danger';
  if (trend.warningPct !== null && pct > trend.warningPct) return 'warning';
  return 'normal';
}

/**
 * Estado de cada medida de cada registro. Las tendencias dependen de los registros
 * anteriores, por eso se calcula sobre toda la lista.
 */
export function computeStatuses(metrics: Metric[], config: ThresholdConfig, custom: readonly CustomMeasure[] = []): Map<string, MetricStatuses> {
  const sorted = [...metrics].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const result = new Map<string, MetricStatuses>();
  const history = new Map<string, Point[]>();

  for (const m of sorted) {
    const time = new Date(m.createdAt).getTime();
    const bp = parseBloodPressure(m.bloodPressure);
    const statuses: MetricStatuses = { ...NORMAL };

    // Lo que diga cada tipo de aviso; con los dos, cuenta el más grave.
    const check = (key: keyof MetricStatuses, value: unknown, rule: Rule): void => {
      if (!isNumber(value)) return;
      const points = history.get(key) ?? [];
      const levels = rangeLevels(rule);
      const trend = activeTrend(rule);
      statuses[key] = worstStatus([
        levels ? rangeStatus(value, levels) : 'normal',
        trend ? trendStatus(value, time, points, trend) : 'normal',
      ]);
      history.set(key, [...points, { time, value }]);
    };

    check('systolic', bp?.sys, config.systolic);
    check('diastolic', bp?.dia, config.diastolic);
    check('pulse', m.pulse, config.pulse);
    check('spo2', m.spo2, config.spo2);
    check('ca125', m.ca125, config.ca125);
    check('weight', m.weight, config.weight);

    const extra = (m.values ?? {}) as Record<string, unknown>;
    for (const key of EXTRA_KEYS) check(key, extra[key], config[key]);
    for (const measure of custom) check(measure.key, extra[measure.key], measure);

    result.set(m.id, statuses);
  }
  return result;
}

export interface WeightLimits {
  warning: number | null;
  danger: number | null;
}

/**
 * Para cada registro de peso, el peso a partir del cual salta el aviso o la alerta:
 * la misma regla que su estado, para poder dibujarla en la gráfica.
 */
export function weightTrendLimits(metrics: Metric[], trend: TrendRule): Map<string, WeightLimits> {
  const weights = metrics
    .filter(m => isNumber(m.weight))
    .map(m => ({ id: m.id, time: new Date(m.createdAt).getTime(), value: m.weight as number }));
  const sign = trend.direction === 'up' ? 1 : -1;
  const result = new Map<string, WeightLimits>();
  for (const w of weights) {
    const reference = referenceValue(w.time, weights, trend);
    if (reference === null) continue;
    const limit = (pct: number | null) => (pct === null ? null : Math.round(reference * (100 + sign * pct)) / 100);
    result.set(w.id, { warning: limit(trend.warningPct), danger: limit(trend.dangerPct) });
  }
  return result;
}

/** Peor estado de un registro, para el borde de la fila o la tarjeta. */
export function overallStatus(statuses: MetricStatuses | undefined): HealthStatus {
  return statuses ? worstStatus(Object.values(statuses)) : 'normal';
}
