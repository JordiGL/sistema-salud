import { BadRequestException } from '@nestjs/common';
import type { CustomMeasure } from './custom-measures.js';
import { EXTRA_KEYS, type ExtraMeasure } from './extra-measures.js';

/** Medidas que puede llevar un perfil (los mismos nombres que los campos del registro). */
export const MEASURES = [
  'bloodPressure',
  'pulse',
  'spo2',
  'ca125',
  'weight',
] as const;
export type Measure = (typeof MEASURES)[number];

/** Las que puede activar un perfil: las cinco de siempre y las nuevas (van en `values`). */
export const ALL_MEASURES: readonly (Measure | ExtraMeasure)[] = [
  ...MEASURES,
  ...EXTRA_KEYS,
];
export type ProfileMeasure = Measure | ExtraMeasure | `custom:${string}`;

/** Clave de los ajustes del perfil donde se guardan las elegidas. */
export const MEASURES_KEY = 'measures';

/** Sin nada guardado, las cinco de siempre: las nuevas vienen desactivadas. */
export const DEFAULT_MEASURES: ProfileMeasure[] = [...MEASURES];

/**
 * Con las que nace un perfil: CA-125 es opcional, lo activa quien lo necesite. Se guardan al
 * crearlo, así los perfiles anteriores sin nada guardado lo conservan.
 */
export const NEW_PROFILE_MEASURES: ProfileMeasure[] = DEFAULT_MEASURES.filter(
  (m) => m !== 'ca125',
);

/** Lista válida y sin repetidos, en el orden de ALL_MEASURES; al menos una. */
export function parseMeasures(
  input: unknown,
  custom: readonly CustomMeasure[] = [],
): ProfileMeasure[] {
  const all: ProfileMeasure[] = [
    ...ALL_MEASURES,
    ...custom.filter((m) => !m.archived).map((m) => m.key as ProfileMeasure),
  ];
  if (
    !Array.isArray(input) ||
    !input.every((m) => (all as readonly unknown[]).includes(m))
  ) {
    throw new BadRequestException('INVALID_MEASURES');
  }
  const measures = all.filter((m) => input.includes(m));
  if (measures.length === 0) throw new BadRequestException('NO_MEASURES');
  return measures;
}

/** Medidas desactivadas que traen valor en un registro (null o vacío no cuentan: borran). */
export function disabledWithValue(
  data: Partial<Record<Measure, unknown>>,
  enabled: readonly ProfileMeasure[],
): Measure[] {
  return MEASURES.filter(
    (m) =>
      !enabled.includes(m) &&
      data[m] !== undefined &&
      data[m] !== null &&
      data[m] !== '',
  );
}
