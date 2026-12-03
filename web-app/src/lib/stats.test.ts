import { describe, it, expect } from 'vitest';
import { calculateStats } from './stats';

describe('calculateStats', () => {
  it('redondea la media a los decimales pedidos', () => {
    expect(calculateStats([75.5, 76, 76.4], 1)?.avg).toBe(76);
    expect(calculateStats([75.5, 75.8], 1)?.avg).toBe(75.7);
  });

  it('calcula mínimo, máximo y media redondeada', () => {
    expect(calculateStats([70, 80, 91])).toEqual({ min: 70, max: 91, avg: 80 });
  });

  it('ignora valores nulos, indefinidos y NaN', () => {
    expect(calculateStats([null, 60, undefined, NaN, 100])).toEqual({ min: 60, max: 100, avg: 80 });
  });

  it('devuelve null si no hay números válidos', () => {
    expect(calculateStats([])).toBeNull();
    expect(calculateStats([null, undefined])).toBeNull();
  });
});
