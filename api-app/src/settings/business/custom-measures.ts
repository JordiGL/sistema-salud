import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { ExtraLevels, ExtraRange } from './extra-measures.js';
import type { CustomMeasureRow } from '../persistence/custom-measure-row.js';
import { MAX_NAME } from './custom-options.js';

/** Medidas que crea el usuario (MEJORAS-25, punto 3). Sus valores van en `values` como `custom:<id>`. */
export const MEASURE_GROUPS = ['vitals', 'body', 'lab'] as const;
export type MeasureGroup = (typeof MEASURE_GROUPS)[number];

export const CUSTOM_MEASURE_PREFIX = 'custom:';
export const MAX_CUSTOM_MEASURES = 20;
const MAX_UNIT = 12;

export interface CustomMeasure extends ExtraLevels {
  /** Lo que se guarda en los registros: `custom:<id>`. */
  key: string;
  name: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  group: MeasureGroup;
  archived: boolean;
}

export const isCustomKey = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith(CUSTOM_MEASURE_PREFIX);

export function toCustomMeasure(row: CustomMeasureRow): CustomMeasure {
  return {
    key: `${CUSTOM_MEASURE_PREFIX}${row.id}`,
    name: row.name,
    unit: row.unit,
    decimals: row.decimals,
    min: row.min,
    max: row.max,
    warning: { min: row.warningMin, max: row.warningMax },
    danger: { min: row.dangerMin, max: row.dangerMax },
    group: (MEASURE_GROUPS as readonly string[]).includes(row.group)
      ? (row.group as MeasureGroup)
      : 'vitals',
    archived: row.archived,
  };
}

export const newCustomMeasureId = () => randomBytes(4).toString('hex');

const number = (value: unknown, code: string): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BadRequestException(code);
  }
  return value;
};

const optional = (value: unknown, code: string): number | null =>
  value === undefined || value === null || value === ''
    ? null
    : number(value, code);

function range(input: unknown, code: string): ExtraRange {
  const { min, max } = (input ?? {}) as Record<string, unknown>;
  const low = optional(min, code);
  const high = optional(max, code);
  if (low !== null && high !== null && low > high) {
    throw new BadRequestException(code);
  }
  return { min: low, max: high };
}

function text(value: unknown, max: number, code: string): string {
  const clean =
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!clean || clean.length > max) throw new BadRequestException(code);
  return clean;
}

export type CustomMeasureInput = Omit<CustomMeasure, 'key' | 'archived'>;

/** Una medida completa (al crear). Todo se valida: la API no se fía de la web. */
export function parseCustomMeasure(input: unknown): CustomMeasureInput {
  const body = (input ?? {}) as Record<string, unknown>;
  const decimals = number(body.decimals ?? 0, 'MEASURE_DECIMALS');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 3) {
    throw new BadRequestException('MEASURE_DECIMALS');
  }
  const min = number(body.min, 'MEASURE_LIMITS');
  const max = number(body.max, 'MEASURE_LIMITS');
  if (min >= max) throw new BadRequestException('MEASURE_LIMITS');
  const group = body.group ?? 'vitals';
  if (!(MEASURE_GROUPS as readonly unknown[]).includes(group)) {
    throw new BadRequestException('MEASURE_GROUP');
  }
  return {
    name: text(body.name, MAX_NAME, 'MEASURE_NAME'),
    unit: text(body.unit ?? '', MAX_UNIT, 'MEASURE_UNIT'),
    decimals,
    min,
    max,
    warning: range(body.warning, 'MEASURE_THRESHOLDS'),
    danger: range(body.danger, 'MEASURE_THRESHOLDS'),
    group: group as MeasureGroup,
  };
}

/** Lo que se puede cambiar de una existente: el resto (límites, decimales) lo fijan los registros. */
export function parseCustomMeasureChanges(
  input: unknown,
): Partial<CustomMeasureInput> & { archived?: boolean } {
  const body = (input ?? {}) as Record<string, unknown>;
  const changes: Partial<CustomMeasureInput> & { archived?: boolean } = {};
  if (body.name !== undefined)
    changes.name = text(body.name, MAX_NAME, 'MEASURE_NAME');
  if (body.unit !== undefined)
    changes.unit = text(body.unit, MAX_UNIT, 'MEASURE_UNIT');
  if (body.warning !== undefined)
    changes.warning = range(body.warning, 'MEASURE_THRESHOLDS');
  if (body.danger !== undefined)
    changes.danger = range(body.danger, 'MEASURE_THRESHOLDS');
  if (body.group !== undefined) {
    if (!(MEASURE_GROUPS as readonly unknown[]).includes(body.group)) {
      throw new BadRequestException('MEASURE_GROUP');
    }
    changes.group = body.group as MeasureGroup;
  }
  if (body.archived !== undefined) {
    if (typeof body.archived !== 'boolean') {
      throw new BadRequestException('MEASURE_ARCHIVED');
    }
    changes.archived = body.archived;
  }
  return changes;
}
