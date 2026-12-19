import { describe, it, expect } from 'vitest';
import { computeStatuses, overallStatus, parseBloodPressure, rangeStatus, weightTrendLimits } from './thresholds';
import { DEFAULT_THRESHOLDS, ThresholdConfig } from '@/types/thresholds';
import type { Metric } from '@/types/metrics';

const metric = (id: string, day: number, fields: Partial<Metric>): Metric => ({
  id,
  createdAt: new Date(Date.UTC(2026, 0, day)).toISOString(),
  ...fields,
});

const statusOf = (metrics: Metric[], id: string, config: ThresholdConfig = DEFAULT_THRESHOLDS) =>
  computeStatuses(metrics, config).get(id)!;

describe('valores por defecto (los que había fijos en el código)', () => {
  it.each([
    [129, 'normal'],
    [130, 'warning'],
    [139, 'warning'],
    [140, 'danger'],
  ])('sistólica %i → %s', (value, expected) => {
    expect(rangeStatus(value, DEFAULT_THRESHOLDS.systolic)).toBe(expected);
  });

  it.each([
    [84, 'normal'],
    [85, 'warning'],
    [90, 'danger'],
  ])('diastólica %i → %s', (value, expected) => {
    expect(rangeStatus(value, DEFAULT_THRESHOLDS.diastolic)).toBe(expected);
  });

  it.each([
    [44, 'danger'],
    [45, 'warning'],
    [60, 'normal'],
    [100, 'normal'],
    [101, 'warning'],
    [120, 'warning'],
    [121, 'danger'],
  ])('pulso %i → %s', (value, expected) => {
    expect(rangeStatus(value, DEFAULT_THRESHOLDS.pulse)).toBe(expected);
  });

  it.each([
    [92, 'danger'],
    [93, 'warning'],
    [95, 'normal'],
  ])('SpO2 %i → %s', (value, expected) => {
    expect(rangeStatus(value, DEFAULT_THRESHOLDS.spo2)).toBe(expected);
  });

  it('CA125 por encima de 35 → aviso', () => {
    expect(rangeStatus(35, DEFAULT_THRESHOLDS.ca125)).toBe('normal');
    expect(rangeStatus(36, DEFAULT_THRESHOLDS.ca125)).toBe('warning');
  });
});

describe('computeStatuses', () => {
  it('evalúa la tensión por separado', () => {
    const s = statusOf([metric('a', 1, { bloodPressure: '145/80' })], 'a');
    expect(s.systolic).toBe('danger');
    expect(s.diastolic).toBe('normal');
    expect(overallStatus(s)).toBe('danger');
  });

  it('peso: compara con el máximo de los últimos 30 días', () => {
    const metrics = [
      metric('a', 1, { weight: 60 }),
      metric('b', 10, { weight: 62 }),
      metric('c', 20, { weight: 58.5 }), // -5,6 % respecto a 62 → aviso
      metric('d', 25, { weight: 55.5 }), // -10,5 % → alerta
    ];
    const all = computeStatuses(metrics, DEFAULT_THRESHOLDS);
    expect(all.get('a')!.weight).toBe('normal');
    expect(all.get('b')!.weight).toBe('normal');
    expect(all.get('c')!.weight).toBe('warning');
    expect(all.get('d')!.weight).toBe('danger');
  });

  it('peso: sin ninguno en el periodo, compara con el último anterior', () => {
    // El último (61) y no el máximo antiguo (70).
    const metrics = [metric('a', 1, { weight: 70 }), metric('b', 10, { weight: 61 }), metric('c', 60, { weight: 57 })];
    expect(statusOf(metrics, 'c').weight).toBe('warning');
  });

  it('CA125: avisa por subida solo si la regla está activada', () => {
    const metrics = [metric('a', 1, { ca125: 10 }), metric('b', 5, { ca125: 14 })]; // +40 %
    expect(statusOf(metrics, 'b').ca125).toBe('normal');

    const withRise = structuredClone(DEFAULT_THRESHOLDS);
    withRise.ca125.trend.warningPct = 25;
    expect(statusOf(metrics, 'b', withRise).ca125).toBe('warning');
  });

  it('respeta umbrales personalizados', () => {
    const custom = structuredClone(DEFAULT_THRESHOLDS);
    custom.pulse.warning.max = 90;
    expect(statusOf([metric('a', 1, { pulse: 95 })], 'a', custom).pulse).toBe('warning');
    expect(statusOf([metric('a', 1, { pulse: 95 })], 'a').pulse).toBe('normal');
  });
});

describe('parseBloodPressure', () => {
  it('separa sistólica y diastólica', () => {
    expect(parseBloodPressure('120/80')).toEqual({ sys: 120, dia: 80 });
    expect(parseBloodPressure('')).toBeNull();
    expect(parseBloodPressure(undefined)).toBeNull();
  });
});

describe('weightTrendLimits', () => {
  const record = (id: string, day: number, weight: number) =>
    ({ id, weight, createdAt: new Date(Date.UTC(2026, 0, day, 8)).toISOString() }) as Parameters<typeof weightTrendLimits>[0][number];
  const rule = { direction: 'down' as const, days: 30, warningPct: 5, dangerPct: 10 };

  it('calcula los límites desde el máximo del periodo anterior, sin contar el propio registro', () => {
    const limits = weightTrendLimits([record('a', 1, 60), record('b', 10, 70), record('c', 20, 66)], rule);
    expect(limits.has('a')).toBe(false);
    expect(limits.get('b')).toEqual({ warning: 57, danger: 54 });
    expect(limits.get('c')).toEqual({ warning: 66.5, danger: 63 });
  });

  it('sin pesos en el periodo usa el último anterior, y respeta los límites desactivados', () => {
    // Sin importar el orden de entrada (la API los da del más nuevo al más antiguo).
    const limits = weightTrendLimits([record('c', 90, 66), record('b', 10, 60), record('a', 1, 70)], rule);
    expect(limits.get('c')).toEqual({ warning: 57, danger: 54 });
    expect(limits.has('a')).toBe(false);
    expect(weightTrendLimits([record('a', 1, 70), record('b', 5, 60)], { ...rule, dangerPct: null }).get('b')).toEqual({ warning: 66.5, danger: null });
  });
});
