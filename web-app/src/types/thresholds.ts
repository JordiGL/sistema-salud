/**
 * Límites de una medida. Un valor está fuera si es menor que `min` o mayor que `max`.
 * null = sin límite por ese lado. Debe coincidir con api-app/src/settings/business/thresholds.ts.
 */
export interface Range {
  min: number | null;
  max: number | null;
}

export interface LevelRanges {
  warning: Range;
  danger: Range;
}

import { EXTRA_KEYS, EXTRA_MEASURES, type ExtraMeasure } from '@/lib/extra-measures';

/** Tipo de aviso de una medida: por límites (mayor o menor), por tendencia o los dos. */
export const ALERT_TYPES = ['range', 'trend', 'both'] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

/** Cuánto tiene que subir o bajar, en %, para avisar. */
export interface TrendRule {
  direction: 'up' | 'down';
  /** Se compara con los últimos N días; null = con la medición anterior. */
  days: number | null;
  warningPct: number | null;
  dangerPct: number | null;
}

/** Los avisos de una medida. Lo que no corresponde a su tipo se guarda, pero no avisa. */
export interface MeasureAlerts extends LevelRanges {
  /** null = sin avisos. */
  type: AlertType | null;
  trend: TrendRule;
}

export const NO_TREND: TrendRule = {
  direction: 'up',
  days: null,
  warningPct: null,
  dangerPct: null,
};

export type RangeMetric = 'systolic' | 'diastolic' | 'pulse' | 'spo2' | 'ca125' | 'weight' | ExtraMeasure;

export type ThresholdConfig = Record<RangeMetric, MeasureAlerts>;

const byRange = (warning: Range, danger: Range, type: AlertType = 'range', trend: TrendRule = NO_TREND): MeasureAlerts =>
  ({ type, warning, danger, trend: { ...trend } });

const NONE: Range = { min: null, max: null };

/** Valores por defecto (los mismos que la API). Se usan si la API no responde. */
export const DEFAULT_THRESHOLDS: ThresholdConfig = {
  ...(Object.fromEntries(EXTRA_KEYS.map(key => {
    const { warning, danger } = EXTRA_MEASURES[key].thresholds;
    return [key, byRange(warning, danger)];
  })) as Record<ExtraMeasure, MeasureAlerts>),
  systolic: byRange({ min: null, max: 129 }, { min: null, max: 139 }),
  diastolic: byRange({ min: null, max: 84 }, { min: null, max: 89 }),
  pulse: byRange({ min: 60, max: 100 }, { min: 45, max: 120 }),
  spo2: byRange({ min: 95, max: null }, { min: 93, max: null }),
  ca125: byRange({ min: null, max: 35 }, NONE, 'both'),
  weight: byRange(NONE, NONE, 'trend', { direction: 'down', days: 30, warningPct: 5, dangerPct: 10 }),
};
