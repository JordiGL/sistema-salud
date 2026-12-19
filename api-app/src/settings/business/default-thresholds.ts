// Sin dependencias: la web lo importa en un test para comprobar que sus valores coinciden.
import {
  EXTRA_KEYS,
  EXTRA_MEASURES,
  type ExtraMeasure,
} from './extra-measures.js';

/**
 * Límites de una medida. Un valor está fuera si es menor que `min` o mayor que `max`.
 * null = sin límite por ese lado.
 */
export interface Range {
  min: number | null;
  max: number | null;
}

export interface LevelRanges {
  warning: Range;
  danger: Range;
}

export interface ThresholdConfig extends Record<ExtraMeasure, LevelRanges> {
  systolic: LevelRanges;
  diastolic: LevelRanges;
  pulse: LevelRanges;
  spo2: LevelRanges;
  ca125: LevelRanges & {
    /** Aviso si sube más de este % respecto a la medición anterior (null = desactivado). */
    riseWarningPct: number | null;
  };
  weight: {
    /** Aviso / alerta si se pierde más de este % del peso en el periodo. */
    lossWarningPct: number | null;
    lossDangerPct: number | null;
    periodDays: number;
  };
}

/** Valores por defecto: los mismos que tenía la app fijos en el código. */
export const DEFAULT_THRESHOLDS: ThresholdConfig = {
  ...(Object.fromEntries(
    EXTRA_KEYS.map((key) => [key, EXTRA_MEASURES[key].thresholds]),
  ) as Record<ExtraMeasure, LevelRanges>),
  systolic: {
    warning: { min: null, max: 129 },
    danger: { min: null, max: 139 },
  },
  diastolic: {
    warning: { min: null, max: 84 },
    danger: { min: null, max: 89 },
  },
  pulse: { warning: { min: 60, max: 100 }, danger: { min: 45, max: 120 } },
  spo2: { warning: { min: 95, max: null }, danger: { min: 93, max: null } },
  ca125: {
    warning: { min: null, max: 35 },
    danger: { min: null, max: null },
    riseWarningPct: null,
  },
  weight: { lossWarningPct: 5, lossDangerPct: 10, periodDays: 30 },
};
