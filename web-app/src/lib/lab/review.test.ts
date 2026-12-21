import { describe, expect, it } from 'vitest';
import { MAX_CUSTOM_MEASURES, type CustomMeasure } from '@/lib/custom-measures';
import type { Metric } from '@/types/metrics';
import type { LabRow } from './match';
import { reviewRow, roomLeft, savedOnDay, toLabResults } from './review';

// Todos los datos de este archivo son inventados.

const row = (extra: Partial<LabRow> = {}): LabRow => ({
  index: 0,
  id: 'ca125',
  key: 'ca125',
  name: 'CA-125',
  value: 14,
  unit: 'U/mL',
  decimals: 1,
  min: 0,
  max: 100,
  range: { min: 0, max: 35 },
  doubts: [],
  line: 'CA-125 SERUM (10334-1) 14.00 U/mL',
  section: 'markers',
  change: 'none',
  ...extra,
});
const hemoglobin = row({ id: 'hemoglobin', key: null, name: 'Hemoglobina', unit: 'g/dL', value: 11.4, range: { min: 12, max: 18 }, change: 'create' });
const nothing = () => null;

describe('repasar un análisis', () => {
  it('marca lo que ya se lleva y no lo nuevo ni lo que hay que mirar', () => {
    const checked = (r: LabRow, saved: () => number | null = nothing) => reviewRow(r, {}, saved).checked;
    expect(checked(row())).toBe(true);
    expect(checked(hemoglobin)).toBe(false);
    expect(checked(row({ doubts: ['separator'] }))).toBe(false);
    expect(checked(row({ value: 500 }))).toBe(false);
    expect(checked(row(), () => 12)).toBe(false);
  });

  it('borrar un valor para corregirlo no lo desmarca', () => {
    expect(reviewRow(row(), { value: '' }, nothing)).toMatchObject({ checked: true, error: 'empty' });
  });

  it('manda lo que decida la persona, salvo en lo que no puede activar', () => {
    expect(reviewRow(row(), { checked: false }, nothing).checked).toBe(false);
    expect(reviewRow(row({ doubts: ['separator'] }), { checked: true }, nothing).checked).toBe(true);
    expect(reviewRow(row({ change: 'locked' }), { checked: true }, nothing).checked).toBe(false);
  });

  it('dice qué falla: vacío, imposible o avisos cruzados', () => {
    const error = (r: LabRow, edit: object) => reviewRow(r, edit, nothing).error;
    expect(error(row(), { value: '' })).toBe('empty');
    expect(error(row(), { value: '-1' })).toBe('tooLow');
    expect(error(row(), { value: '101' })).toBe('tooHigh');
    expect(error(row(), { value: '14,5' })).toBeNull();
    expect(error(hemoglobin, { min: '20' })).toBe('warnings');
  });

  it('encuentra lo ya apuntado ese día, en la hora de la app, sin contar lo de los aparatos', () => {
    const metric = (extra: Partial<Metric>) => ({ id: '1', createdAt: '2026-02-03T07:00:00.000Z', ...extra }) as Metric;
    const metrics = [
      metric({ ca125: 14 }),
      metric({ values: { glucose: 140 }, source: 'device' }),
      metric({ values: { hba1c: 5.4 }, source: 'document' }),
      // Las 23:30 UTC del día 2 son las 0:30 del 3 en Madrid.
      metric({ weight: 60, createdAt: '2026-02-02T23:30:00.000Z' }),
    ];
    const saved = savedOnDay(metrics, '2026-02-03');
    expect([saved('ca125'), saved('glucose'), saved('hba1c'), saved('weight')]).toEqual([14, null, 5.4, 60]);
    expect(savedOnDay(metrics, '2026-02-04')('ca125')).toBeNull();
  });

  it('prepara solo lo marcado, sin la línea del PDF; lo nuevo, con sus avisos', () => {
    const rows = [
      reviewRow(row(), { value: '15' }, nothing),
      reviewRow(hemoglobin, { checked: true, max: '' }, nothing),
      reviewRow(row({ id: 'glucose', key: 'glucose', change: 'enable' }), {}, nothing),
    ];
    const results = toLabResults(rows);
    expect(results).toEqual([
      { key: 'ca125', value: 15 },
      { value: 11.4, measure: expect.objectContaining({ name: 'Hemoglobina', group: 'lab', type: 'range', warning: { min: 12, max: null }, danger: { min: null, max: null } }) },
    ]);
    expect(JSON.stringify(results)).not.toContain('SERUM');
    const noWarnings = toLabResults([reviewRow(hemoglobin, { checked: true, min: '', max: '' }, nothing)]);
    expect(noWarnings[0]).toMatchObject({ measure: { type: null } });
  });

  it('cuenta las medidas propias que caben: las archivadas no ocupan hasta que vuelven', () => {
    const own = (archived: boolean) => ({ archived }) as CustomMeasure;
    const custom = [...Array(MAX_CUSTOM_MEASURES - 1).fill(own(false)), own(true)];
    const mark = (r: LabRow) => reviewRow(r, { checked: true }, nothing);
    expect(roomLeft([reviewRow(hemoglobin, {}, nothing)], custom)).toBe(1);
    expect(roomLeft([mark(hemoglobin)], custom)).toBe(0);
    expect(roomLeft([mark(hemoglobin), mark(row({ change: 'restore' }))], custom)).toBe(-1);
  });
});
