import { describe, expect, it } from 'vitest';
import { MEASURES, ALL_MEASURES, measuresWithData, onlyMeasures } from './measures';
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
    expect(onlyMeasures(metrics, ALL_MEASURES)).toBe(metrics);
  });

  it('quita los valores de las medidas desactivadas y los registros que se quedan vacíos', () => {
    const metrics = [
      metric({ id: 'a', pulse: 70, weight: 60, weightLocation: 'home', notes: 'x' }),
      metric({ id: 'b', weight: 61, weightLocation: 'home' }),
    ];
    expect(onlyMeasures(metrics, ['pulse'])).toEqual([metric({ id: 'a', pulse: 70, notes: 'x' })]);
  });
});

describe('medidas de serie nuevas', () => {
  it('cuentan como datos y se quitan si el perfil no las lleva', () => {
    const metrics = [metric({ pulse: 70, values: { glucose: 104 } }), metric({ values: { temperature: 36.6 } })];
    expect(measuresWithData(metrics, ['pulse', 'glucose', 'temperature', 'hba1c'])).toEqual(['pulse', 'glucose', 'temperature']);
    const kept = onlyMeasures(metrics, ['pulse', 'glucose']);
    expect(kept).toHaveLength(1);
    expect(kept[0].values).toEqual({ glucose: 104 });
  });
});
