/** Medida → nombre del aparato que la midió: `{ pulse: 'H6M 123' }`. Lo que no está se escribió a mano. */
export type Sources = Record<string, string>;

const COLUMNS = ['bloodPressure', 'pulse', 'spo2', 'weight', 'ca125'] as const;
/** Como mucho, lo que admite `sourceName`. */
const MAX_NAME = 60;

type Measured = Partial<Record<(typeof COLUMNS)[number], unknown>> & {
  source?: string | null;
  sourceName?: string | null;
  sources?: unknown;
  values?: unknown;
};

const entriesOf = (value: unknown) =>
  Object.entries((value ?? {}) as Record<string, unknown>);

/** Las medidas que tiene el registro. */
export const measuredKeys = (metric: Measured): string[] => [
  ...COLUMNS.filter((key) => (metric[key] ?? '') !== ''),
  ...entriesOf(metric.values)
    .filter(([, value]) => value != null)
    .map(([key]) => key),
];

/**
 * Qué aparato midió cada valor del registro. En los que no llevan `sources`: de una base viene
 * todo, y de la web, antes de guardarlo por valor, solo el pulso. Copiado en la web
 * (lib/source.ts); un test comprueba que dan lo mismo.
 */
export function sourcesOf(metric: Measured): Sources {
  if (metric.source !== 'bluetooth' && metric.source !== 'device') return {};
  const keys = measuredKeys(metric);
  if (metric.sources) {
    return Object.fromEntries(
      entriesOf(metric.sources).filter(([key]) => keys.includes(key)),
    ) as Sources;
  }
  const measured =
    metric.source === 'device' ? keys : keys.filter((key) => key === 'pulse');
  return Object.fromEntries(
    measured.map((key) => [key, metric.sourceName ?? '']),
  );
}

/** Los nombres de los aparatos, sin repetir. */
export const namesOf = (sources: Sources): string | null =>
  [...new Set(Object.values(sources))]
    .filter(Boolean)
    .join(', ')
    .slice(0, MAX_NAME) || null;

/** Si lo que llega vale: un nombre por medida, y solo de las que lleva el registro. */
export const areValidSources = (input: unknown, metric: Measured): boolean => {
  const keys = measuredKeys(metric);
  return entriesOf(input).every(
    ([key, name]) =>
      keys.includes(key) &&
      typeof name === 'string' &&
      name.trim() !== '' &&
      name.length <= MAX_NAME &&
      !name.includes('\0'),
  );
};
