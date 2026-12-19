import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import { computeStatuses } from './thresholds';
import { customOutOfRange, groupOf, valueInfo, type CustomMeasure } from './custom-measures';
import { onlyMeasures } from './measures';
import type { Metric } from '@/types/metrics';
import { DEFAULT_HISTORY_FILTERS, filterHistory } from './history-filter';
import { parseReportParams, summarize } from './report';

const cholesterol: CustomMeasure = {
  key: 'custom:1a2b3c4d',
  name: 'Colesterol',
  unit: 'mg/dL',
  decimals: 0,
  min: 50,
  max: 500,
  warning: { min: null, max: 200 },
  danger: { min: null, max: 240 },
  group: 'lab',
  type: 'range',
  trend: { direction: 'up', days: null, warningPct: null, dangerPct: null },
  archived: false,
};

const metric = (values: Metric['values']): Metric => ({ id: 'm', createdAt: '2026-12-01T10:00:00Z', values }) as Metric;

describe('medidas propias', () => {
  it('su estado sale de los límites que puso el usuario', () => {
    const at = (value: number) =>
      computeStatuses([metric({ [cholesterol.key]: value })], DEFAULT_THRESHOLDS, [cholesterol]).get('m')?.[cholesterol.key];
    expect(at(180)).toBe('normal');
    expect(at(210)).toBe('warning');
    expect(at(250)).toBe('danger');
  });

  it('sin la definición, el valor no tiene estado', () => {
    expect(computeStatuses([metric({ [cholesterol.key]: 999 })], DEFAULT_THRESHOLDS).get('m')?.[cholesterol.key]).toBeUndefined();
  });

  it('avisa del primer valor fuera de lo posible', () => {
    const list = [cholesterol];
    expect(customOutOfRange({ '1a2b3c4d': '10' }, list)).toEqual({ id: '1a2b3c4d', message: 'Validation.tooLow' });
    expect(customOutOfRange({ '1a2b3c4d': '900' }, list)).toEqual({ id: '1a2b3c4d', message: 'Validation.tooHigh' });
    expect(customOutOfRange({ '1a2b3c4d': '' }, list)).toBeNull();
    expect(customOutOfRange({ '1a2b3c4d': '210' }, list)).toBeNull();
  });

  it('de serie o propia, da su unidad y su grupo', () => {
    expect(valueInfo('glucose', [])?.unit).toBe('mg/dL');
    expect(valueInfo(cholesterol.key, [cholesterol])?.unit).toBe('mg/dL');
    expect(valueInfo(cholesterol.key, [])).toBeNull();
    expect(groupOf('hba1c', [])).toBe('lab');
    expect(groupOf(cholesterol.key, [cholesterol])).toBe('lab');
  });

  it('desactivada, no se enseña en los registros', () => {
    const data = [metric({ [cholesterol.key]: 210, glucose: 100 })];
    expect(onlyMeasures(data, ['glucose'])[0].values).toEqual({ glucose: 100 });
    expect(onlyMeasures(data, ['glucose', cholesterol.key])[0].values).toEqual({ glucose: 100, [cholesterol.key]: 210 });
  });
});

describe('medidas propias en filtros e informe', () => {
  const data = [
    { id: 'a', createdAt: '2026-12-01T10:00:00Z', values: { [cholesterol.key]: 180 } },
    { id: 'b', createdAt: '2026-12-02T10:00:00Z', values: { [cholesterol.key]: 250 } },
    { id: 'c', createdAt: '2026-12-03T10:00:00Z', pulse: 70 },
  ] as Metric[];

  it('el filtro por medida deja solo los registros con ese valor', () => {
    const filtered = filterHistory(data, { ...DEFAULT_HISTORY_FILTERS, kind: cholesterol.key }, new Map());
    expect(filtered.map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('el resumen del informe incluye la medida con su unidad y lo fuera de rango', () => {
    const statuses = computeStatuses(data, DEFAULT_THRESHOLDS, [cholesterol]);
    const [summary] = summarize(data, statuses, [cholesterol.key], [cholesterol]);
    expect(summary.measure.unit).toBe('mg/dL');
    expect(summary).toMatchObject({ first: 180, last: 250, count: 2, outOfRange: 1 });
    expect(summarize(data, statuses, [cholesterol.key])).toEqual([]);
  });

  it('el informe acepta las medidas propias en la dirección', () => {
    const { sections } = parseReportParams({ incluir: `pulse,${cholesterol.key},nada` });
    expect(sections).toEqual(['pulse', cholesterol.key]);
  });
});
