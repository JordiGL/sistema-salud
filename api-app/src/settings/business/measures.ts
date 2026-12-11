import { BadRequestException } from '@nestjs/common';

/** Medidas que puede llevar un perfil (los mismos nombres que los campos del registro). */
export const MEASURES = [
  'bloodPressure',
  'pulse',
  'spo2',
  'ca125',
  'weight',
] as const;
export type Measure = (typeof MEASURES)[number];

/** Sin nada guardado, todas. */
export const DEFAULT_MEASURES: Measure[] = [...MEASURES];

/** Lista válida y sin repetidos, en el orden de MEASURES; al menos una. */
export function parseMeasures(input: unknown): Measure[] {
  if (
    !Array.isArray(input) ||
    !input.every((m) => (MEASURES as readonly unknown[]).includes(m))
  ) {
    throw new BadRequestException('INVALID_MEASURES');
  }
  const measures = MEASURES.filter((m) => input.includes(m));
  if (measures.length === 0) throw new BadRequestException('NO_MEASURES');
  return measures;
}

/** Medidas desactivadas que traen valor en un registro (null o vacío no cuentan: borran). */
export function disabledWithValue(
  data: Partial<Record<Measure, unknown>>,
  enabled: readonly Measure[],
): Measure[] {
  return MEASURES.filter(
    (m) =>
      !enabled.includes(m) &&
      data[m] !== undefined &&
      data[m] !== null &&
      data[m] !== '',
  );
}
