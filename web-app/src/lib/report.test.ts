import { describe, expect, it } from 'vitest';
import { changePct, filterPeriod, latestValues, lastEventPerType, parseReportParams, presetPeriod, reportQuery, summarize } from './report';
import { computeStatuses } from './thresholds';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import type { HealthEvent, Metric } from '@/types/metrics';

const metric = (id: string, createdAt: string, extra: Partial<Metric>): Metric => ({ id, createdAt, ...extra });

describe('presetPeriod', () => {
  it('cuenta los meses hacia atrás desde hoy, en la zona de la app', () => {
    expect(presetPeriod('3m', new Date('2026-12-08T10:00:00Z'))).toEqual({ from: '2026-09-08', to: '2026-12-08' });
    expect(presetPeriod('1y', new Date('2026-12-08T10:00:00Z'))).toEqual({ from: '2025-12-08', to: '2026-12-08' });
  });

  it('a las 23:30 UTC ya es el día siguiente en Madrid', () => {
    expect(presetPeriod('1m', new Date('2026-12-08T23:30:00Z')).to).toBe('2026-12-09');
  });

  it('un mes antes del 31 de marzo es el último día de febrero', () => {
    expect(presetPeriod('1m', new Date('2026-03-31T10:00:00Z')).from).toBe('2026-02-28');
  });
});

describe('parseReportParams', () => {
  const now = new Date('2026-12-08T10:00:00Z');

  it('lee el periodo y las secciones', () => {
    expect(parseReportParams({ tipo: 'completo', desde: '2026-01-01', hasta: '2026-02-01', incluir: 'bp,events' }, now)).toEqual({
      type: 'full',
      events: 'all',
      period: { from: '2026-01-01', to: '2026-02-01' },
      sections: ['bp', 'events'],
    });
  });

  it('con datos que faltan o no valen usa 3 meses y todo', () => {
    const result = parseReportParams({ desde: '2026-05-01', hasta: '2026-01-01', incluir: 'nada' }, now);
    expect(result.type).toBe('simple');
    expect(result.period).toEqual({ from: '2026-09-08', to: '2026-12-08' });
    expect(result.sections).toContain('events');
    expect(result.sections).toHaveLength(13);
  });

  it('es lo contrario de reportQuery', () => {
    const query = Object.fromEntries(new URLSearchParams(reportQuery('full', { from: '2026-01-01', to: '2026-03-01' }, ['pulse'], 'last')));
    expect(parseReportParams(query, now)).toEqual({ type: 'full', events: 'last', period: { from: '2026-01-01', to: '2026-03-01' }, sections: ['pulse'] });
  });
});

describe('filterPeriod', () => {
  it('incluye los dos días extremos (en hora de Madrid) y ordena del más antiguo al más reciente', () => {
    const metrics = [
      metric('c', '2026-02-01T22:30:00Z', { pulse: 70 }), // 1 feb 23:30 en Madrid: dentro
      metric('a', '2025-12-31T23:30:00Z', { pulse: 70 }), // 1 ene 00:30 en Madrid: dentro
      metric('x', '2026-02-01T23:30:00Z', { pulse: 70 }), // 2 feb en Madrid: fuera
    ];
    const events: HealthEvent[] = [{ id: 'e', date: '2026-01-15T10:00:00Z', createdAt: '2026-01-15T10:00:00Z', type: 'OTHER' }];
    const result = filterPeriod(metrics, events, { from: '2026-01-01', to: '2026-02-01' });
    expect(result.metrics.map(m => m.id)).toEqual(['a', 'c']);
    expect(result.events).toHaveLength(1);
  });
});

describe('summarize', () => {
  const metrics = [
    metric('1', '2026-01-01T10:00:00Z', { bloodPressure: '120/80', pulse: 70 }),
    metric('2', '2026-01-02T10:00:00Z', { bloodPressure: '150/95', pulse: 110 }),
    metric('3', '2026-01-03T10:00:00Z', { pulse: 64 }),
  ];
  const statuses = computeStatuses(metrics, DEFAULT_THRESHOLDS);

  it('da último, media, mínimo, máximo y cuántos están fuera de rango', () => {
    const [sys, dia, pulse] = summarize(metrics, statuses, ['bp', 'pulse']);
    expect(sys).toMatchObject({ lastAt: '2026-01-02T10:00:00Z', first: 120, last: 150, min: 120, max: 150, avg: 135, count: 2, outOfRange: 1 });
    expect(dia.measure.key).toBe('diastolic');
    expect(pulse).toMatchObject({ first: 70, last: 64, avg: 81, count: 3, outOfRange: 1 });
  });

  it('se salta las medidas sin datos o no pedidas', () => {
    expect(summarize(metrics, statuses, ['weight', 'spo2'])).toEqual([]);
    expect(summarize(metrics, statuses, ['pulse']).map(s => s.measure.key)).toEqual(['pulse']);
  });
});

describe('changePct', () => {
  it('calcula el cambio con un decimal', () => {
    expect(changePct(68.2, 65.4)).toBe(-4.1);
    expect(changePct(0, 5)).toBeNull();
  });

});

describe('lastEventPerType', () => {
  const ev = (id: string, date: string, type: string): HealthEvent => ({ id, date, createdAt: date, type });
  const events = [
    ev('q1', '2025-06-01T10:00:00Z', 'CHEMO'),
    ev('v1', '2025-07-01T10:00:00Z', 'VISIT'),
    ev('q2', '2025-08-01T10:00:00Z', 'CHEMO'),
    ev('q3', '2026-03-01T10:00:00Z', 'CHEMO'),
  ];

  it('da el último de cada tipo hasta el final del periodo, el más reciente primero', () => {
    expect(lastEventPerType(events, { from: '2026-01-01', to: '2026-02-01' }).map(e => e.id)).toEqual(['q2', 'v1']);
    expect(lastEventPerType(events, { from: '2026-01-01', to: '2026-12-01' }).map(e => e.id)).toEqual(['q3', 'v1']);
    expect(lastEventPerType([], { from: '2026-01-01', to: '2026-02-01' })).toEqual([]);
  });
});

describe('latestValues', () => {
  const period = { from: '2026-10-01', to: '2026-12-01' };
  const metrics = [
    metric('c', '2027-01-10T10:00:00Z', { pulse: 99 }), // después del periodo: no cuenta
    metric('b', '2026-05-10T10:00:00Z', { pulse: 72 }),
    metric('a', '2026-02-10T10:00:00Z', { pulse: 80 }),
  ];

  it('da el último hasta el final del periodo, aunque sea de antes, y el anterior a él', () => {
    const { rows, missing } = latestValues(metrics, period, ['pulse', 'weight']);
    expect(rows).toHaveLength(1);
    expect(rows[0].last).toMatchObject({ id: 'b', value: 72, earlier: true });
    expect(rows[0].previous).toMatchObject({ value: 80 });
    expect(missing).toEqual(['weight']);
  });

  it('un 0 es un resultado, también en el resumen de siempre', () => {
    const zero = [metric('z', '2026-11-01T10:00:00Z', { ca125: 0 })];
    expect(latestValues(zero, period, ['ca125']).rows[0]).toMatchObject({ last: { value: 0, earlier: false }, previous: null });
    expect(summarize(zero, new Map(), ['ca125'])[0]).toMatchObject({ last: 0, count: 1 });
  });

  it('en el pulso, la tensión, el oxígeno y el peso, un 0 es un hueco', () => {
    const gap = [metric('z', '2026-11-01T10:00:00Z', { pulse: 0, spo2: 0, weight: 0, bloodPressure: '0/0' })];
    expect(latestValues(gap, period, ['bp', 'pulse', 'spo2', 'weight']).rows).toEqual([]);
    expect(summarize(gap, new Map(), ['bp', 'pulse', 'spo2', 'weight'])).toEqual([]);
  });
});
