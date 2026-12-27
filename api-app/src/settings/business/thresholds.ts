import { BadRequestException } from '@nestjs/common';

import { EXTRA_KEYS } from './extra-measures.js';
import {
  ALERT_TYPES,
  DEFAULT_THRESHOLDS,
  type AlertType,
  type Range,
  type ThresholdConfig,
  type TrendRule,
} from './default-thresholds.js';

export * from './default-thresholds.js';

const RANGE_METRICS = [
  'systolic',
  'diastolic',
  'pulse',
  'spo2',
  'ca125',
  'weight',
  ...EXTRA_KEYS,
] as const;

/** Código de cada error, para que la web muestre el mensaje en su idioma. */
export type ThresholdErrorCode =
  | 'invalid'
  | 'notNumber'
  | 'minAboveMax'
  | 'dangerMaxBelowWarning'
  | 'dangerMinAboveWarning'
  | 'trendDangerBelowWarning'
  | 'periodDays';

/** 400 con el mensaje (en castellano, para los registros), el código y la medida afectada. */
function fail(
  code: ThresholdErrorCode,
  message: string,
  field?: string,
): never {
  throw new BadRequestException({
    message,
    code,
    metric: field?.split('.')[0],
  });
}

/** Número >= 0 o null. */
function limit(value: unknown, field: string): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    fail('notNumber', `${field}: debe ser un número positivo o vacío`, field);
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
    fail(
      'minAboveMax',
      `${field}: el mínimo debe ser menor que el máximo`,
      field,
    );
  }
  return result;
}

/** Valida una regla de tendencia. */
export function parseTrend(value: unknown, metric: string): TrendRule {
  const t = (value ?? {}) as Record<string, unknown>;
  const direction = t.direction ?? 'up';
  if (direction !== 'up' && direction !== 'down') {
    fail('invalid', `${metric}.trend: dirección desconocida`, metric);
  }
  const days = t.days ?? null;
  if (
    days !== null &&
    (typeof days !== 'number' ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 365)
  ) {
    fail(
      'periodDays',
      `${metric}.trend.days: debe ser un número entero entre 1 y 365`,
      metric,
    );
  }
  const warningPct = limit(t.warningPct, `${metric}.trend.warningPct`);
  const dangerPct = limit(t.dangerPct, `${metric}.trend.dangerPct`);
  if (warningPct !== null && dangerPct !== null && dangerPct < warningPct) {
    fail(
      'trendDangerBelowWarning',
      `${metric}: el % de alerta debe ser mayor o igual que el de aviso`,
      metric,
    );
  }
  return { direction, days, warningPct, dangerPct };
}

/** Las reglas fijas que se guardaban antes de poder elegir el tipo (CA-125 y peso). */
function legacyTrend(metric: string, data: Record<string, unknown>): unknown {
  if (metric === 'ca125' && data.riseWarningPct !== undefined) {
    return { direction: 'up', days: null, warningPct: data.riseWarningPct };
  }
  if (metric === 'weight' && data.lossWarningPct !== undefined) {
    return {
      direction: 'down',
      days: data.periodDays ?? DEFAULT_THRESHOLDS.weight.trend.days,
      warningPct: data.lossWarningPct,
      dangerPct: data.lossDangerPct,
    };
  }
  return undefined;
}

/** Valida los umbrales recibidos y devuelve una configuración completa y limpia. */
export function parseThresholds(input: unknown): ThresholdConfig {
  if (typeof input !== 'object' || input === null)
    fail('invalid', 'Formato de umbrales inválido');
  const data = input as Record<string, Record<string, unknown>>;
  const config = structuredClone(DEFAULT_THRESHOLDS);

  for (const metric of RANGE_METRICS) {
    // Unos umbrales guardados antes de las medidas nuevas no las traen: quedan los de serie.
    if (
      data[metric] === undefined &&
      (metric === 'weight' || EXTRA_KEYS.some((k) => k === metric))
    ) {
      continue;
    }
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
        'dangerMaxBelowWarning',
        `${metric}: el máximo de alerta debe ser mayor o igual que el de aviso`,
        metric,
      );
    }
    if (
      warning.min !== null &&
      danger.min !== null &&
      danger.min > warning.min
    ) {
      fail(
        'dangerMinAboveWarning',
        `${metric}: el mínimo de alerta debe ser menor o igual que el de aviso`,
        metric,
      );
    }

    // null = sin avisos; si no viene, el de serie.
    const type =
      levels.type === undefined ? DEFAULT_THRESHOLDS[metric].type : levels.type;
    if (type !== null && !(ALERT_TYPES as readonly unknown[]).includes(type)) {
      fail('invalid', `${metric}.type: tipo de aviso desconocido`, metric);
    }
    const trend =
      levels.trend ??
      legacyTrend(metric, levels) ??
      DEFAULT_THRESHOLDS[metric].trend;

    config[metric] = {
      type: type as AlertType | null,
      warning,
      danger,
      trend: parseTrend(trend, metric),
    };
  }

  return config;
}
