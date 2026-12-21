import type { AlertType, TrendRule } from '@/types/thresholds';
import { labMeasureName } from './lab-names';
import { EXTRA_MEASURES, isExtraMeasure, type ExtraLevels, type ExtraMeasure } from './extra-measures';

/** Medidas que crea el usuario (MEJORAS-25, punto 3): sus valores van en `Metric.values` como `custom:<id>`. */
export type CustomKey = `custom:${string}`;

/** Dónde sale una medida en «Nuevo registro»: constantes vitales, cuerpo o análisis. */
export type MeasureGroup = 'vitals' | 'body' | 'lab';
export const MEASURE_GROUPS: readonly MeasureGroup[] = ['vitals', 'body', 'lab'];

export interface CustomMeasure extends ExtraLevels {
  key: CustomKey;
  name: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  group: MeasureGroup;
  /** Tipo de aviso; null = aún sin elegir. */
  type: AlertType | null;
  trend: TrendRule;
  archived: boolean;
}

export const MAX_CUSTOM_MEASURES = 40;

export const isCustomKey = (value: unknown): value is CustomKey => typeof value === 'string' && value.startsWith('custom:');

/** Grupo de las medidas de serie. */
export const BUILT_IN_GROUP: Record<string, MeasureGroup> = {
  bloodPressure: 'vitals',
  pulse: 'vitals',
  spo2: 'vitals',
  glucose: 'vitals',
  temperature: 'vitals',
  weight: 'body',
  bodyFat: 'body',
  muscleMass: 'body',
  bodyWater: 'body',
  basalMetabolism: 'body',
  ca125: 'lab',
  hba1c: 'lab',
};

/** Las propias con su nombre en el idioma de la pantalla, si son de las que trae un análisis. */
export const inLocale = <T extends { name: string }>(custom: readonly T[], locale: string): T[] =>
  custom.map((measure) => ({ ...measure, name: labMeasureName(measure.name, locale === 'ca' ? 'ca' : 'es') }));

export function groupOf(key: string, custom: readonly CustomMeasure[]): MeasureGroup {
  return custom.find((m) => m.key === key)?.group ?? BUILT_IN_GROUP[key] ?? 'vitals';
}

export interface ValueInfo {
  unit: string;
  decimals: number;
  min: number;
  max: number;
  thresholds: ExtraLevels;
}

/** Unidad, decimales, límites y umbrales de una medida de `values`, de serie o propia. */
export function valueInfo(key: string, custom: readonly CustomMeasure[]): ValueInfo | null {
  if (isExtraMeasure(key)) return EXTRA_MEASURES[key as ExtraMeasure];
  const own = custom.find((m) => m.key === key);
  return own
    ? { unit: own.unit, decimals: own.decimals, min: own.min, max: own.max, thresholds: { warning: own.warning, danger: own.danger } }
    : null;
}

/** Primer valor propio fuera de los límites que dio el usuario al crear la medida, si lo hay. */
export function customOutOfRange(
  values: Record<string, string> | undefined,
  list: readonly CustomMeasure[],
): { id: string; message: 'Validation.tooLow' | 'Validation.tooHigh' } | null {
  for (const [id, raw] of Object.entries(values ?? {})) {
    const measure = list.find((m) => m.key === `custom:${id}`);
    if (!measure || raw === '') continue;
    const value = Number(raw);
    if (Number.isNaN(value) || value < measure.min) return { id, message: 'Validation.tooLow' };
    if (value > measure.max) return { id, message: 'Validation.tooHigh' };
  }
  return null;
}
