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
    expect(parseThresholds({})).toEqual({
      ...DEFAULT_THRESHOLDS,
      systolic: {
        warning: { min: null, max: null },
        danger: { min: null, max: null },
      },
      diastolic: {
        warning: { min: null, max: null },
        danger: { min: null, max: null },
      },
      pulse: {
        warning: { min: null, max: null },
        danger: { min: null, max: null },
      },
      spo2: {
        warning: { min: null, max: null },
        danger: { min: null, max: null },
      },
      ca125: {
        warning: { min: null, max: null },
        danger: { min: null, max: null },
        riseWarningPct: null,
      },
      weight: { lossWarningPct: null, lossDangerPct: null, periodDays: 30 },
    });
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
    config.weight.periodDays = 0;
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
