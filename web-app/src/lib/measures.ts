import type { Metric } from '@/types/metrics';
import { isCustomKey, type CustomKey } from './custom-measures';
import { EXTRA_KEYS, isExtraMeasure, type ExtraMeasure } from './extra-measures';

/** Medidas que puede llevar un perfil (ver api-app/src/settings/business/measures.ts). */
export const MEASURES = ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight'] as const;
export type Measure = (typeof MEASURES)[number];

/** Las que puede llevar un perfil: las cinco de siempre y las de serie nuevas (van en `values`). */
export type ProfileMeasure = Measure | ExtraMeasure | CustomKey;
/** Las de serie: las cinco de siempre y las nuevas, sin las propias del perfil. */
export type BuiltInMeasure = Measure | ExtraMeasure;
export const ALL_MEASURES: readonly BuiltInMeasure[] = [...MEASURES, ...EXTRA_KEYS];

/** Valor de una medida en un registro, sea de las cinco de siempre o de las nuevas. */
export function measureValue(metric: Metric, measure: ProfileMeasure): number | string | undefined {
  if (isExtraMeasure(measure) || isCustomKey(measure)) return metric.values?.[measure];
  return metric[measure];
}

/** Gráficas (pestañas y secciones del informe) → medida que muestran. */
export const CHART_MEASURE = {
  bp: 'bloodPressure',
  pulse: 'pulse',
  spo2: 'spo2',
  ca125: 'ca125',
  weight: 'weight',
  // Las de serie nuevas: la pantalla se llama como la medida.
  ...(Object.fromEntries(EXTRA_KEYS.map((key) => [key, key])) as { [K in ExtraMeasure]: K }),
} as const satisfies Record<string, ProfileMeasure>;
export type ChartKey = keyof typeof CHART_MEASURE;

export function isMeasure(value: string): value is Measure {
  return (MEASURES as readonly string[]).includes(value);
}

export function isProfileMeasure(value: string): value is ProfileMeasure {
  return (ALL_MEASURES as readonly string[]).includes(value) || isCustomKey(value);
}

/**
 * Medidas de las que hay algún registro: solo esas tienen pantalla en el menú. `older` son los
 * registros de pulso de una base que aún no se han cargado.
 */
export function measuresWithData(metrics: Metric[], measures: readonly ProfileMeasure[], older = 0): ProfileMeasure[] {
  return measures.filter(
    (m) => (m === 'pulse' && older > 0) || metrics.some((metric) => {
      const value = measureValue(metric, m);
      return value != null && value !== '';
    }),
  );
}

/**
 * Quita de los registros las medidas que el perfil ya no lleva (desactivarlas no borra
 * nada), y los registros que se quedan sin ninguna.
 */
export function onlyMeasures(metrics: Metric[], measures: readonly ProfileMeasure[]): Metric[] {
  const hidesCustom = metrics.some((m) => Object.keys(m.values ?? {}).some((key) => isCustomKey(key) && !measures.includes(key)));
  if (!hidesCustom && ALL_MEASURES.every((m) => measures.includes(m))) return metrics;
  return metrics
    .map((metric) => {
      const copy = { ...metric };
      for (const m of MEASURES) if (!measures.includes(m)) delete copy[m];
      if (!measures.includes('weight')) delete copy.weightLocation;
      if (copy.values) {
        const kept = Object.fromEntries(Object.entries(copy.values).filter(([key]) => (measures as readonly string[]).includes(key)));
        if (Object.keys(kept).length) copy.values = kept;
        else delete copy.values;
      }
      return copy;
    })
    .filter((metric) => [...ALL_MEASURES, ...measures.filter(isCustomKey)].some((m) => {
      const value = measureValue(metric, m);
      return value != null && value !== '';
    }));
}
