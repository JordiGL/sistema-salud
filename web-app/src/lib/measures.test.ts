import { describe, expect, it } from 'vitest';
import { MEASURES, measuresWithData, onlyMeasures } from './measures';
import type { Metric } from '@/types/metrics';

const metric = (values: Partial<Metric>): Metric => ({ id: 'm', createdAt: '2026-12-01T10:00:00Z', ...values });

describe('measuresWithData', () => {
  it('solo las medidas de las que hay algún registro, en el orden de siempre', () => {
    const metrics = [metric({ weight: 60 }), metric({ bloodPressure: '120/80', pulse: 70 })];
    expect(measuresWithData(metrics, MEASURES)).toEqual(['bloodPressure', 'pulse', 'weight']);
  });

  it('sin registros, ninguna', () => {
    expect(measuresWithData([], MEASURES)).toEqual([]);
  });

  it('no cuenta las medidas desactivadas ni los valores vacíos', () => {
    const metrics = [metric({ pulse: 70, weight: 60, spo2: undefined, notes: 'x' })];
    expect(measuresWithData(metrics, ['pulse', 'spo2'])).toEqual(['pulse']);
  });

  it('el pulso de una base que aún no se ha cargado cuenta', () => {
    expect(measuresWithData([], MEASURES, 5)).toEqual(['pulse']);
    expect(measuresWithData([], ['weight'], 5)).toEqual([]);
  });
});

describe('onlyMeasures', () => {
  it('con todas las medidas no cambia nada', () => {
    const metrics = [metric({ pulse: 70 })];
    expect(onlyMeasures(metrics, MEASURES)).toBe(metrics);
  });

  it('quita los valores de las medidas desactivadas y los registros que se quedan vacíos', () => {
    const metrics = [
      metric({ id: 'a', pulse: 70, weight: 60, weightLocation: 'home', notes: 'x' }),
      metric({ id: 'b', weight: 61, weightLocation: 'home' }),
    ];
    expect(onlyMeasures(metrics, ['pulse'])).toEqual([metric({ id: 'a', pulse: 70, notes: 'x' })]);
  });
});
