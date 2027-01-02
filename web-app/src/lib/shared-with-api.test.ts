import { describe, expect, it } from 'vitest';
import { CONTEXT_OPTIONS, EVENT_TYPES, LOCATION_OPTIONS } from './options';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
// Archivos de la API sin dependencias, importados directamente.
import { CONTEXT_KEYS, EVENT_TYPES as API_EVENT_TYPES, LOCATION_KEYS } from '../../../api-app/src/health/business/metric-options';
import { DEFAULT_THRESHOLDS as API_DEFAULT_THRESHOLDS } from '../../../api-app/src/settings/business/default-thresholds';
import { computeStatuses as apiComputeStatuses } from '../../../api-app/src/settings/business/metric-status';
import { computeStatuses } from './thresholds';
import { EXTRA_MEASURES } from './extra-measures';
import { EXTRA_MEASURES as API_EXTRA_MEASURES } from '../../../api-app/src/settings/business/extra-measures';
import { LAB_TESTS } from './lab/catalog';
import { LAB_NAMES, labMeasureName } from './lab-names';
import { LAB_NAMES as API_LAB_NAMES } from '../../../api-app/src/settings/business/lab-names';
import type { Metric } from '@/types/metrics';
import { sourcesOf } from './source';
import { sourcesOf as apiSourcesOf } from '../../../api-app/src/health/business/metric-sources';

// Web y API tienen copias de estas listas y valores: si cambia una, este test avisa.
describe('valores compartidos con la API', () => {
  it('las claves de contexto y lugar coinciden', () => {
    expect(CONTEXT_OPTIONS.map((o) => o.key)).toEqual(CONTEXT_KEYS);
    expect(LOCATION_OPTIONS.map((o) => o.key)).toEqual(LOCATION_KEYS);
  });

  it('los tipos de evento coinciden', () => {
    expect([...EVENT_TYPES]).toEqual(API_EVENT_TYPES);
  });

  it('el catálogo de medidas nuevas coincide', () => {
    expect(EXTRA_MEASURES).toEqual(API_EXTRA_MEASURES);
  });

  it('los nombres de las pruebas de un análisis son los del catálogo, en los dos idiomas', () => {
    expect(LAB_NAMES).toEqual(LAB_TESTS.filter((t) => !t.key && t.name.es !== t.name.ca).map((t) => [t.name.es, t.name.ca]));
    expect(API_LAB_NAMES).toEqual(LAB_NAMES);
    expect([labMeasureName('Hematòcrit', 'es'), labMeasureName('Hematocrito', 'ca'), labMeasureName('Mi medida', 'ca')]).toEqual(['Hematocrito', 'Hematòcrit', 'Mi medida']);
  });

  it('qué aparato midió cada valor se decide igual', () => {
    const values = { bloodPressure: '118/76', pulse: 64, values: { glucose: 104 }, sourceName: 'Omron' };
    for (const source of ['manual', 'document', 'bluetooth', 'device'] as const) {
      for (const sources of [undefined, null, { glucose: 'Contour', spo2: 'Oxi' }]) {
        const metric = { id: '1', createdAt: '', ...values, source, sources };
        expect(sourcesOf(metric)).toEqual(apiSourcesOf(metric));
      }
    }
  });

  it('los umbrales por defecto coinciden', () => {
    expect(DEFAULT_THRESHOLDS).toEqual(API_DEFAULT_THRESHOLDS);
  });

  it('los estados de cada registro se calculan igual (la API los usa para notificar)', () => {
    const day = (d: number) => new Date(Date.UTC(2026, 10, d)).toISOString();
    const metrics = [
      { id: '1', createdAt: day(1), bloodPressure: '150/95', pulse: 50, spo2: 92, weight: 70, ca125: 20 },
      { id: '2', createdAt: day(5), bloodPressure: '125/82', pulse: 101, spo2: 96, weight: 66, ca125: 40 },
      { id: '3', createdAt: day(10), pulse: 70, weight: 62, ca125: 30 },
      { id: '4', createdAt: day(20), bloodPressure: 'mal', weight: 69 },
      { id: '5', createdAt: day(21), values: { glucose: 200, temperature: 38.9 } },
    ] as Metric[];
    const config = { ...DEFAULT_THRESHOLDS, ca125: { ...DEFAULT_THRESHOLDS.ca125, trend: { ...DEFAULT_THRESHOLDS.ca125.trend, warningPct: 10 } } };
    expect(apiComputeStatuses(metrics, config)).toEqual(computeStatuses(metrics, config));
  });
});
