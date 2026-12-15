import type { Metric } from '@/types/metrics';

/** Medidas que puede llevar un perfil (ver api-app/src/settings/business/measures.ts). */
export const MEASURES = ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight'] as const;
export type Measure = (typeof MEASURES)[number];

/** Gráficas (pestañas y secciones del informe) → medida que muestran. */
export const CHART_MEASURE = {
  bp: 'bloodPressure',
  pulse: 'pulse',
  spo2: 'spo2',
  ca125: 'ca125',
  weight: 'weight',
} as const satisfies Record<string, Measure>;
export type ChartKey = keyof typeof CHART_MEASURE;

export function isMeasure(value: string): value is Measure {
  return (MEASURES as readonly string[]).includes(value);
}

/**
 * Medidas de las que hay algún registro: solo esas tienen pantalla en el menú. `older` son los
 * registros de pulso de una base que aún no se han cargado.
 */
export function measuresWithData(metrics: Metric[], measures: readonly Measure[], older = 0): Measure[] {
  return measures.filter(
    (m) => (m === 'pulse' && older > 0) || metrics.some((metric) => metric[m] != null && metric[m] !== ''),
  );
}

/**
 * Quita de los registros las medidas que el perfil ya no lleva (desactivarlas no borra
 * nada), y los registros que se quedan sin ninguna.
 */
export function onlyMeasures(metrics: Metric[], measures: readonly Measure[]): Metric[] {
  if (measures.length === MEASURES.length) return metrics;
  return metrics
    .map((metric) => {
      const copy = { ...metric };
      for (const m of MEASURES) if (!measures.includes(m)) delete copy[m];
      if (!measures.includes('weight')) delete copy.weightLocation;
      return copy;
    })
    .filter((metric) => MEASURES.some((m) => metric[m] != null && metric[m] !== ''));
}
