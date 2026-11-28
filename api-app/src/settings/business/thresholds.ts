import { BadRequestException } from '@nestjs/common';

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

export interface ThresholdConfig {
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

const RANGE_METRICS = [
  'systolic',
  'diastolic',
  'pulse',
  'spo2',
  'ca125',
] as const;

function fail(message: string): never {
  throw new BadRequestException(message);
}

/** Número >= 0 o null. */
function limit(value: unknown, field: string): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    fail(`${field}: debe ser un número positivo o vacío`);
  }
  return value;
}

function range(value: unknown, field: string): Range {
  const r = (value ?? {}) as Record<string, unknown>;
  const result = {
    min: limit(r.min, `${field}.min`),
    max: limit(r.max, `${field}.max`),
  };
  if (result.min !== null && result.max !== null && result.min >= result.max) {
    fail(`${field}: el mínimo debe ser menor que el máximo`);
  }
  return result;
}

/** Valida los umbrales recibidos y devuelve una configuración completa y limpia. */
export function parseThresholds(input: unknown): ThresholdConfig {
  if (typeof input !== 'object' || input === null)
    fail('Formato de umbrales inválido');
  const data = input as Record<string, Record<string, unknown>>;
  const config = structuredClone(DEFAULT_THRESHOLDS);

  for (const metric of RANGE_METRICS) {
    const levels = data[metric] ?? {};
    const warning = range(levels.warning, `${metric}.warning`);
    const danger = range(levels.danger, `${metric}.danger`);

    // La alerta debe estar más lejos de lo normal que el aviso.
    if (
      warning.max !== null &&
      danger.max !== null &&
      danger.max < warning.max
    ) {
      fail(
        `${metric}: el máximo de alerta debe ser mayor o igual que el de aviso`,
      );
    }
    if (
      warning.min !== null &&
      danger.min !== null &&
      danger.min > warning.min
    ) {
      fail(
        `${metric}: el mínimo de alerta debe ser menor o igual que el de aviso`,
      );
    }
    config[metric].warning = warning;
    config[metric].danger = danger;
  }

  config.ca125.riseWarningPct = limit(
    data.ca125?.riseWarningPct,
    'ca125.riseWarningPct',
  );

  const weight = data.weight ?? {};
  const lossWarningPct = limit(weight.lossWarningPct, 'weight.lossWarningPct');
  const lossDangerPct = limit(weight.lossDangerPct, 'weight.lossDangerPct');
  if (
    lossWarningPct !== null &&
    lossDangerPct !== null &&
    lossDangerPct < lossWarningPct
  ) {
    fail('weight: el % de alerta debe ser mayor o igual que el de aviso');
  }
  const periodDays = weight.periodDays ?? DEFAULT_THRESHOLDS.weight.periodDays;
  if (
    typeof periodDays !== 'number' ||
    !Number.isInteger(periodDays) ||
    periodDays < 1 ||
    periodDays > 365
  ) {
    fail('weight.periodDays: debe ser un número entero entre 1 y 365');
  }
  config.weight = { lossWarningPct, lossDangerPct, periodDays };

  return config;
}
