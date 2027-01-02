import type { Metric } from '@/types/metrics';
import { ALL_MEASURES, MEASURES, type ProfileMeasure } from './measures';

/** Medida con un aparato (desde la app o por una base), no escrita a mano ni leída de un análisis. */
export const fromDevice = (metric: Metric) => metric.source === 'bluetooth' || metric.source === 'device';

/** Que no se ha escrito a mano: de un aparato o de un documento. */
export const hasOrigin = (metric: Metric) => fromDevice(metric) || metric.source === 'document';

/** Medida → nombre del aparato que la midió. Lo que no está se escribió a mano. */
export type Sources = Partial<Record<ProfileMeasure, string>>;

/** Las medidas que tiene el registro. */
export const measuredKeys = (metric: Metric): ProfileMeasure[] => [
  ...MEASURES.filter((key) => (metric[key] ?? '') !== ''),
  ...(Object.keys(metric.values ?? {}) as ProfileMeasure[]).filter((key) => metric.values?.[key as keyof typeof metric.values] != null),
];

/**
 * Qué aparato midió cada valor del registro. En los que no llevan `sources`: de una base viene
 * todo, y de la web, antes de guardarlo por valor, solo el pulso. Copia de la API
 * (health/business/metric-sources.ts); un test comprueba que dan lo mismo.
 */
export function sourcesOf(metric: Metric): Sources {
  if (!fromDevice(metric)) return {};
  const keys = measuredKeys(metric);
  if (metric.sources) {
    return Object.fromEntries(Object.entries(metric.sources).filter(([key]) => keys.includes(key as ProfileMeasure)));
  }
  const measured = metric.source === 'device' ? keys : keys.filter((key) => key === 'pulse');
  return Object.fromEntries(measured.map((key) => [key, metric.sourceName ?? '']));
}

/** Como mucho, lo que admite la API. */
const MAX_NAME = 60;

/** Los nombres de los aparatos, sin repetir; null si no hay ninguno. */
export const namesOf = (sources: Sources): string | null =>
  [...new Set(Object.values(sources))].filter(Boolean).join(', ').slice(0, MAX_NAME) || null;

/** Lo leído de un aparato, tal como se puso en el formulario. */
export type Readings = Partial<Record<ProfileMeasure, { value: string; name: string }>>;

/** De lo que hay en el formulario, lo que sigue como lo dejó un aparato: corregido a mano, ya no. */
export function readSources(readings: Readings, current: Partial<Record<ProfileMeasure, unknown>>): Sources {
  return Object.fromEntries(
    ALL_MEASURES.filter((key) => readings[key]?.value === String(current[key] ?? '')).map((key) => [key, readings[key]!.name]),
  );
}
