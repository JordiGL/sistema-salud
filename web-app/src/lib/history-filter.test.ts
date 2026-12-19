import { describe, expect, it } from 'vitest';
import { DEFAULT_HISTORY_FILTERS, filterHistory } from './history-filter';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { MetricStatuses } from './thresholds';

const NOW = new Date('2026-11-28T12:00:00Z').getTime();
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

const metric = (id: string, days: number, extra: Partial<Metric> = {}): Metric =>
  ({ id, createdAt: daysAgo(days), ...extra }) as Metric;
const event = (id: string, days: number, notes = ''): HealthEvent =>
  ({ id, date: daysAgo(days), createdAt: daysAgo(days), type: 'CHEMOTHERAPY', notes });

const normal: MetricStatuses = {
  systolic: 'normal', diastolic: 'normal', pulse: 'normal', spo2: 'normal', ca125: 'normal', weight: 'normal',
  glucose: 'normal', hba1c: 'normal', temperature: 'normal', bodyFat: 'normal', muscleMass: 'normal', bodyWater: 'normal', basalMetabolism: 'normal',
};

const items = [
  metric('m1', 1, { pulse: 70, notes: 'Después de la sesión', measurementContext: 'exercise' }),
  metric('m2', 20, { bloodPressure: '140/90' }),
  metric('m3', 60, { weight: 60 }),
  event('e1', 3, 'Quimio ciclo 4'),
  { ...event('e2', 5), type: 'BLOOD_TEST' },
];
const statuses = new Map<string, MetricStatuses>([
  ['m1', normal],
  ['m2', { ...normal, systolic: 'danger' }],
  ['m3', normal],
]);

const run = (filters: Partial<typeof DEFAULT_HISTORY_FILTERS>) =>
  filterHistory(items, { ...DEFAULT_HISTORY_FILTERS, ...filters }, statuses, NOW).map((i) => i.id);

describe('filterHistory', () => {
  it('sin filtros devuelve todo', () => {
    expect(run({})).toEqual(['m1', 'm2', 'm3', 'e1', 'e2']);
  });

  it('filtra por periodo', () => {
    expect(run({ period: '7d' })).toEqual(['m1', 'e1', 'e2']);
    expect(run({ period: '30d' })).toEqual(['m1', 'm2', 'e1', 'e2']);
  });

  it('filtra por tipo de medida o eventos', () => {
    expect(run({ kind: 'bloodPressure' })).toEqual(['m2']);
    expect(run({ kind: 'weight' })).toEqual(['m3']);
    expect(run({ kind: 'events' })).toEqual(['e1', 'e2']);
  });

  it('solo fuera de rango deja las mediciones en aviso o alerta', () => {
    expect(run({ onlyOutOfRange: true })).toEqual(['m2']);
  });

  it('filtra por contexto (los eventos no tienen contexto)', () => {
    expect(run({ context: 'exercise' })).toEqual(['m1']);
    expect(run({ context: 'chemo' })).toEqual([]);
  });

  it('con "Eventos" filtra por tipo de evento e ignora el contexto', () => {
    expect(run({ kind: 'events', eventType: 'BLOOD_TEST' })).toEqual(['e2']);
    expect(run({ kind: 'events', eventType: 'all', context: 'exercise' })).toEqual(['e1', 'e2']);
  });

  it('busca en las notas sin distinguir acentos ni mayúsculas', () => {
    expect(run({ search: 'DESPUES' })).toEqual(['m1']);
    expect(run({ search: 'quimio' })).toEqual(['e1']);
  });
});
