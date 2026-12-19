import type { Metric } from '@/types/metrics';
import type { LevelRanges, Range, ThresholdConfig } from '@/types/thresholds';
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

/**
 * Estado de cada medida de cada registro. El peso y la subida de CA125 dependen
 * de los registros anteriores, por eso se calcula sobre toda la lista.
 */
export function computeStatuses(metrics: Metric[], config: ThresholdConfig, custom: readonly CustomMeasure[] = []): Map<string, MetricStatuses> {
  const sorted = [...metrics].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const result = new Map<string, MetricStatuses>();

  const weights: { time: number; value: number }[] = [];
  let previousCa125: number | null = null;

  for (const m of sorted) {
    const time = new Date(m.createdAt).getTime();
    const bp = parseBloodPressure(m.bloodPressure);
    const statuses: MetricStatuses = { ...NORMAL };

    if (bp) {
      statuses.systolic = rangeStatus(bp.sys, config.systolic);
      statuses.diastolic = rangeStatus(bp.dia, config.diastolic);
    }
    statuses.pulse = rangeStatus(m.pulse, config.pulse);
    statuses.spo2 = rangeStatus(m.spo2, config.spo2);

    const extra = (m.values ?? {}) as Record<string, unknown>;
    for (const key of EXTRA_KEYS) {
      const value = extra[key];
      if (isNumber(value)) statuses[key] = rangeStatus(value, config[key]);
    }

    for (const measure of custom) {
      const value = extra[measure.key];
      if (isNumber(value)) statuses[measure.key] = rangeStatus(value, measure);
    }

    if (isNumber(m.ca125)) {
      statuses.ca125 = rangeStatus(m.ca125, config.ca125);
      const rise = config.ca125.riseWarningPct;
      if (
        statuses.ca125 === 'normal' &&
        rise !== null &&
        previousCa125 !== null &&
        previousCa125 > 0 &&
        ((m.ca125 - previousCa125) / previousCa125) * 100 > rise
      ) {
        statuses.ca125 = 'warning';
      }
      previousCa125 = m.ca125;
    }

    if (isNumber(m.weight)) {
      statuses.weight = weightLossStatus(m.weight, time, weights, config.weight);
      weights.push({ time, value: m.weight });
    }

    result.set(m.id, statuses);
  }
  return result;
}

/**
 * Peso con el que se compara: el máximo del periodo anterior y, si en él no hay ninguno,
 * el último anterior, para que una pérdida no pase sin avisar tras un tiempo sin pesarse.
 */
function referenceWeight(
  time: number,
  weights: { time: number; value: number }[],
  periodDays: number,
): number | null {
  const previous = weights.filter(w => w.time < time);
  if (previous.length === 0) return null;
  const since = time - periodDays * DAY_MS;
  const inPeriod = previous.filter(w => w.time >= since);
  if (inPeriod.length > 0) return Math.max(...inPeriod.map(w => w.value));
  return previous.reduce((last, w) => (w.time > last.time ? w : last)).value;
}

export interface WeightLimits {
  warning: number | null;
  danger: number | null;
}

/**
 * Para cada registro de peso, el peso por debajo del cual salta el aviso o la alerta:
 * la misma regla que su estado, para poder dibujarla en la gráfica.
 */
export function weightLossLimits(metrics: Metric[], rule: ThresholdConfig['weight']): Map<string, WeightLimits> {
  const weights = metrics
    .filter(m => isNumber(m.weight))
    .map(m => ({ id: m.id, time: new Date(m.createdAt).getTime(), value: m.weight as number }));
  const result = new Map<string, WeightLimits>();
  for (const w of weights) {
    const reference = referenceWeight(w.time, weights, rule.periodDays);
    if (reference === null) continue;
    const limit = (pct: number | null) => (pct === null ? null : Math.round(reference * (100 - pct)) / 100);
    result.set(w.id, { warning: limit(rule.lossWarningPct), danger: limit(rule.lossDangerPct) });
  }
  return result;
}

/** Pérdida respecto al peso de referencia (ver `referenceWeight`). */
function weightLossStatus(
  weight: number,
  time: number,
  previous: { time: number; value: number }[],
  rule: ThresholdConfig['weight'],
): HealthStatus {
  const reference = referenceWeight(time, previous, rule.periodDays);
  if (reference === null) return 'normal';

  const lossPct = ((reference - weight) / reference) * 100;
  if (rule.lossDangerPct !== null && lossPct > rule.lossDangerPct) return 'danger';
  if (rule.lossWarningPct !== null && lossPct > rule.lossWarningPct) return 'warning';
  return 'normal';
}

/** Peor estado de un registro, para el borde de la fila o la tarjeta. */
export function overallStatus(statuses: MetricStatuses | undefined): HealthStatus {
  return statuses ? worstStatus(Object.values(statuses)) : 'normal';
}
