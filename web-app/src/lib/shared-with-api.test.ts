import { describe, expect, it } from 'vitest';
import { CONTEXT_OPTIONS, LOCATION_OPTIONS } from './options';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
// Archivos de la API sin dependencias, importados directamente.
import { CONTEXT_KEYS, LOCATION_KEYS } from '../../../api-app/src/health/business/metric-options';
import { DEFAULT_THRESHOLDS as API_DEFAULT_THRESHOLDS } from '../../../api-app/src/settings/business/default-thresholds';

// Web y API tienen copias de estas listas y valores: si cambia una, este test avisa.
describe('valores compartidos con la API', () => {
  it('las claves de contexto y lugar coinciden', () => {
    expect(CONTEXT_OPTIONS.map((o) => o.key)).toEqual(CONTEXT_KEYS);
    expect(LOCATION_OPTIONS.map((o) => o.key)).toEqual(LOCATION_KEYS);
  });

  it('los umbrales por defecto coinciden', () => {
    expect(DEFAULT_THRESHOLDS).toEqual(API_DEFAULT_THRESHOLDS);
  });
});
