import { BadRequestException } from '@nestjs/common';
import { isCustomKey, type CustomMeasure } from './custom-measures.js';
import {
  EXTRA_MEASURES,
  isExtraMeasure,
  type ExtraMeasure,
} from './extra-measures.js';

type ExtraValues = Partial<Record<ExtraMeasure | `custom:${string}`, number>>;

/** Medidas nuevas de un registro: solo números de las que existen. */
export function storedValues(value: unknown): ExtraValues {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, v]) =>
        (isExtraMeasure(key) || isCustomKey(key)) && typeof v === 'number',
    ),
  );
}

/**
 * Las medidas nuevas que llegan: claves conocidas y valores dentro de lo posible. null (borrar)
 * solo vale al editar.
 */
export function parseValues(
  input: unknown,
  allowNull: boolean,
  custom: readonly CustomMeasure[] = [],
): Record<string, number | null> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new BadRequestException('INVALID_VALUES');
  }
  const result: Record<string, number | null> = {};
  for (const [key, value] of Object.entries(input)) {
    const own = custom.find((m) => m.key === key && !m.archived);
    if (!isExtraMeasure(key) && !own) {
      throw new BadRequestException(`INVALID_VALUE: ${key}`);
    }
    if (value === null && allowNull) {
      result[key] = null;
      continue;
    }
    const { min, max } = own ?? EXTRA_MEASURES[key as ExtraMeasure];
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < min ||
      value > max
    ) {
      throw new BadRequestException(`VALUE_OUT_OF_RANGE: ${key}`);
    }
    result[key] = value;
  }
  return result;
}
