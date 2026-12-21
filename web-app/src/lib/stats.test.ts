import { describe, it, expect } from 'vitest';
import { calculateStats, lastChange, valueChange } from './stats';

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

describe('lastChange', () => {
  it('da el último valor y la diferencia con el anterior', () => {
    expect(lastChange([66.1, 65.4])).toEqual({ last: 65.4, change: -0.7 });
    expect(lastChange([20, 28, 28])).toEqual({ last: 28, change: 0 });
  });

  it('no hay cambio con un solo valor, ni nada sin valores', () => {
    expect(lastChange([28])).toEqual({ last: 28, change: null });
    expect(lastChange([])).toBeNull();
  });
});

describe('valueChange', () => {
  it('conserva los decimales de los valores', () => {
    expect(valueChange(0.015, 0.012)).toBe(0.003);
    expect(valueChange(65.4, 66.1)).toBe(-0.7);
    expect(valueChange(120, 128)).toBe(-8);
  });

  it('sin uno de los dos no hay cambio', () => {
    expect(valueChange(null, 3)).toBeNull();
    expect(valueChange(3, null)).toBeNull();
  });
});
