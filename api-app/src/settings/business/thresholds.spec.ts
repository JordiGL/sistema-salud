import { describe, it, expect } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { DEFAULT_THRESHOLDS, parseThresholds } from './thresholds.js';
import { computeStatuses } from './metric-status.js';

const clone = () => structuredClone(DEFAULT_THRESHOLDS);

describe('parseThresholds', () => {
  it('acepta los valores por defecto', () => {
    expect(parseThresholds(clone())).toEqual(DEFAULT_THRESHOLDS);
  });

  it('deja sin límite lo que no se envía', () => {
    const parsed = parseThresholds({});
    const none = { min: null, max: null };
    for (const key of [
      'systolic',
      'diastolic',
      'pulse',
      'spo2',
      'ca125',
    ] as const) {
      expect(parsed[key]).toEqual({
        ...DEFAULT_THRESHOLDS[key],
        warning: none,
        danger: none,
      });
    }
    expect(parsed.weight).toEqual(DEFAULT_THRESHOLDS.weight);
  });

  it('rechaza una alerta más suave que el aviso', () => {
    const config = clone();
    config.systolic.danger.max = 120; // aviso en 129
    expect(() => parseThresholds(config)).toThrow(BadRequestException);
  });

  it('rechaza un mínimo mayor que el máximo', () => {
    const config = clone();
    config.pulse.warning = { min: 110, max: 100 };
    expect(() => parseThresholds(config)).toThrow(BadRequestException);
  });

  it('rechaza números negativos o texto', () => {
    const negative = clone();
    negative.spo2.warning.min = -1;
    expect(() => parseThresholds(negative)).toThrow(BadRequestException);

    const text = clone() as unknown as { pulse: { warning: { min: unknown } } };
    text.pulse.warning.min = 'sesenta';
    expect(() => parseThresholds(text)).toThrow(BadRequestException);
  });

  it('valida el periodo del peso', () => {
    const config = clone();
    config.weight.trend.days = 0;
    expect(() => parseThresholds(config)).toThrow(BadRequestException);
  });

  it('el error lleva un código y la medida, para traducirlo en la web', () => {
    const config = clone();
    config.spo2.danger.min = 96; // aviso en 95
    try {
      parseThresholds(config);
      expect.unreachable();
    } catch (error) {
      expect((error as BadRequestException).getResponse()).toMatchObject({
        code: 'dangerMinAboveWarning',
        metric: 'spo2',
      });
    }
  });
});

describe('medidas nuevas', () => {
  it('unos umbrales guardados sin ellas conservan los de serie', () => {
    const old: Record<string, unknown> = { ...clone() };
    for (const key of ['glucose', 'hba1c', 'temperature', 'bodyFat']) {
      delete old[key];
    }
    expect(parseThresholds(old).glucose).toEqual(DEFAULT_THRESHOLDS.glucose);
  });

  it('el estado de una glucosa sale de sus umbrales', () => {
    const statuses = computeStatuses(
      [
        { id: 'a', createdAt: '2026-12-01', values: { glucose: 104 } },
        { id: 'b', createdAt: '2026-12-02', values: { glucose: 200 } },
        { id: 'c', createdAt: '2026-12-03', values: { glucose: 50 } },
      ],
      DEFAULT_THRESHOLDS,
    );
    expect(statuses.get('a')?.glucose).toBe('normal');
    expect(statuses.get('b')?.glucose).toBe('warning');
    expect(statuses.get('c')?.glucose).toBe('danger');
  });
});

describe('tipos de aviso', () => {
  it('sin tipo ni límites no avisa, y se conserva al volver a leerlo', () => {
    const config = clone();
    const none = { min: null, max: null };
    config.pulse = { ...config.pulse, type: null, warning: none, danger: none };
    const parsed = parseThresholds(JSON.parse(JSON.stringify(config)));
    expect(parsed.pulse.type).toBeNull();
    const metrics = [{ id: 'a', createdAt: '2026-12-01', pulse: 200 }];
    expect(computeStatuses(metrics, parsed).get('a')?.pulse).toBe('normal');
  });

  it('convierte las reglas guardadas antes de CA-125 y peso', () => {
    const none = { min: null, max: null };
    const parsed = parseThresholds({
      ca125: { warning: none, danger: none, riseWarningPct: 20 },
      weight: { lossWarningPct: 3, lossDangerPct: null, periodDays: 15 },
    });
    expect(parsed.ca125.type).toBe('both');
    expect(parsed.ca125.trend).toEqual({
      direction: 'up',
      days: null,
      warningPct: 20,
      dangerPct: null,
    });
    expect(parsed.weight.type).toBe('trend');
    expect(parsed.weight.trend).toEqual({
      direction: 'down',
      days: 15,
      warningPct: 3,
      dangerPct: null,
    });
  });

  it('cada tipo avisa solo por lo suyo y con los dos cuenta lo más grave', () => {
    const config = clone();
    config.pulse.trend = {
      direction: 'up',
      days: null,
      warningPct: null,
      dangerPct: 20,
    };
    const metrics = [
      { id: 'a', createdAt: '2026-12-01', pulse: 80 },
      { id: 'b', createdAt: '2026-12-02', pulse: 105 },
    ];
    const status = (type: 'range' | 'trend' | 'both') => {
      config.pulse.type = type;
      return computeStatuses(metrics, config).get('b')?.pulse;
    };
    expect(status('range')).toBe('warning');
    expect(status('trend')).toBe('danger');
    expect(status('both')).toBe('danger');
  });
});
