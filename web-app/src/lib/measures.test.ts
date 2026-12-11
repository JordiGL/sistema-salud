import { describe, expect, it } from 'vitest';
import { MEASURES, onlyMeasures } from './measures';
import type { Metric } from '@/types/metrics';

const metric = (values: Partial<Metric>): Metric => ({ id: 'm', createdAt: '2026-12-01T10:00:00Z', ...values });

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
