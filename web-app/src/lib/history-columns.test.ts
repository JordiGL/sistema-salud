import { describe, expect, it } from 'vitest';
import type { CustomMeasure } from './custom-measures';
import { columnSortValue, foldColumns, groupSummary, visibleHistoryColumns } from './history-columns';
import { ALL_MEASURES } from './measures';

const chol = { key: 'custom:chol', name: 'Colesterol', unit: 'mg/dL', group: 'lab', archived: false } as unknown as CustomMeasure;
const full = {
  bloodPressure: '120/80', pulse: 70, spo2: 97, ca125: 10, weight: 60, weightLocation: 'home',
  values: { glucose: 90, hba1c: 5, temperature: 36, bodyFat: 20, muscleMass: 40, bodyWater: 30, basalMetabolism: 1300, 'custom:chol': 200 },
};

const keys = (context: Partial<Parameters<typeof visibleHistoryColumns>[0]>) =>
  visibleHistoryColumns({ measures: ALL_MEASURES, custom: [chol], data: [full], hidden: [], ...context }).map((c) => c.key);

describe('columnas de «Registros»', () => {
  it('salen todas, por grupos', () => {
    expect(keys({})).toEqual([
      'createdAt',
      'bloodPressure', 'pulse', 'spo2', 'glucose', 'temperature',
      'ca125', 'hba1c', 'custom:chol',
      'weight', 'weightLocation', 'bodyFat', 'muscleMass', 'bodyWater', 'basalMetabolism',
      'measurementContext', 'notes',
    ]);
  });

  it('las de medidas que el perfil no lleva no salen, ni «Lugar» sin peso', () => {
    expect(keys({ measures: ['pulse'], custom: [] })).toEqual(['createdAt', 'pulse', 'measurementContext', 'notes']);
  });

  it('sin ningún valor apuntado, no hay columna', () => {
    expect(keys({ data: [{ pulse: 70 }, { values: {} }] })).toEqual(['createdAt', 'pulse', 'measurementContext', 'notes']);
  });

  it('una propia archivada no tiene columna', () => {
    expect(keys({ custom: [{ ...chol, archived: true }] })).not.toContain('custom:chol');
  });

  it('quita las ocultas; la antigua «Otras medidas» oculta todas las suyas', () => {
    expect(keys({ hidden: ['pulse'] })).not.toContain('pulse');
    const legacy = keys({ hidden: ['values'] });
    expect(legacy).not.toContain('glucose');
    expect(legacy).not.toContain('custom:chol');
    expect(legacy).toContain('pulse');
  });

  it('bajo una gráfica sale su lista, aunque haya columnas ocultas', () => {
    expect(keys({ hidden: ['glucose'], only: ['createdAt', 'glucose', 'notes'] })).toEqual(['createdAt', 'glucose', 'notes']);
  });

  it('pone una raya al empezar cada grupo y antes de la nota', () => {
    const dividers = visibleHistoryColumns({ measures: ALL_MEASURES, data: [full], hidden: [] }).filter((c) => c.divider);
    expect(dividers.map((c) => c.key)).toEqual(['bloodPressure', 'ca125', 'weight', 'measurementContext', 'notes']);
  });

  it('ordena por número, también lo que va en `values`; la tensión, por la sistólica', () => {
    expect(columnSortValue({ bloodPressure: '120/80' }, 'bloodPressure')).toBe(120);
    expect(columnSortValue({}, 'bloodPressure')).toBeUndefined();
    expect(columnSortValue({ values: { glucose: '104' } }, 'glucose')).toBe(104);
    expect(columnSortValue({ values: { 'custom:chol': 200 } }, 'custom:chol')).toBe(200);
    expect(columnSortValue({ measurementContext: 'rest' }, 'measurementContext')).toBe('rest');
  });
});

describe('grupos plegables', () => {
  const columns = visibleHistoryColumns({ measures: ALL_MEASURES, custom: [chol], data: [full], hidden: [] });

  it('la primera vez solo abre el primer grupo', () => {
    const folded = foldColumns(columns, null);
    expect(folded.columns.map((c) => c.key)).toEqual([
      'createdAt', 'bloodPressure', 'pulse', 'spo2', 'glucose', 'temperature', 'group:lab', 'group:body', 'measurementContext', 'notes',
    ]);
    const noVitals = columns.filter((c) => c.group !== 'vitals');
    expect(foldColumns(noVitals, null).groups.map((g) => g.open)).toEqual([true, false]);
  });

  it('respeta lo elegido, aunque sea todo plegado', () => {
    expect(foldColumns(columns, []).groups.map((g) => g.open)).toEqual([false, false, false]);
    expect(foldColumns(columns, ['lab', 'body']).columns.map((c) => c.key)).toContain('custom:chol');
  });

  it('resume lo plegado: fuera, datos o nada', () => {
    const body = foldColumns(columns, []).groups[2]!.columns;
    expect(groupSummary(full, body, {})).toEqual({ kind: 'ok', count: 5 });
    expect(groupSummary(full, body, { weight: 'warning' })).toEqual({ kind: 'warning', count: 1 });
    expect(groupSummary(full, body, { weight: 'warning', bodyFat: 'danger' })).toEqual({ kind: 'danger', count: 2 });
    expect(groupSummary({}, body, {})).toEqual({ kind: 'none', count: 0 });
  });
});
