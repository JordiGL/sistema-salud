import { describe, expect, it } from 'vitest';
import { bucketTicks, bucketUnit, clockHour, groupByClock, groupByUnit, hasVariedHours } from './chart-buckets';

const DAY = 86_400_000;
const at = (iso: string) => ({ timestamp: Date.parse(iso) });
const iso = (ms: number) => new Date(ms).toISOString();

describe('agrupar mediciones', () => {
  it('el día empieza a medianoche de Madrid, no de UTC', () => {
    const days = groupByUnit([at('2026-07-01T21:30:00Z'), at('2026-07-01T22:30:00Z')], 'day');
    expect(days.map(d => iso(d.start))).toEqual(['2026-06-30T22:00:00.000Z', '2026-07-01T22:00:00.000Z']);
  });

  it('los días del cambio de hora duran 23 y 25 horas', () => {
    const [spring] = groupByUnit([at('2026-03-29T10:00:00Z')], 'day');
    const [autumn] = groupByUnit([at('2026-10-25T10:00:00Z')], 'day');
    expect((spring.end - spring.start) / 3_600_000).toBe(23);
    expect((autumn.end - autumn.start) / 3_600_000).toBe(25);
    // Antes y después del cambio, la hora de Madrid.
    expect([clockHour(Date.parse('2026-03-29T00:30:00Z')), clockHour(Date.parse('2026-03-29T01:30:00Z'))]).toEqual([1.5, 3.5]);
  });

  it('un día sin mediciones no sale', () => {
    expect(groupByUnit([at('2026-05-01T10:00:00Z'), at('2026-05-01T12:00:00Z'), at('2026-05-04T10:00:00Z')], 'day').map(d => d.items.length)).toEqual([2, 1]);
  });

  it('la semana va de lunes a domingo, y el mes es el del calendario', () => {
    const points = [at('2026-05-03T10:00:00Z'), at('2026-05-04T10:00:00Z')]; // domingo y lunes
    expect(groupByUnit(points, 'week').map(w => iso(w.start))).toEqual(['2026-04-26T22:00:00.000Z', '2026-05-03T22:00:00.000Z']);
    expect(groupByUnit(points, 'month')).toHaveLength(1);
  });

  it('por horas junta todos los días, en orden', () => {
    const hours = groupByClock([at('2026-07-01T18:10:00Z'), at('2026-01-05T07:30:00Z'), at('2026-07-09T06:45:00Z')]);
    expect(hours.map(h => [h.start, h.items.length])).toEqual([[8, 2], [20, 1]]);
  });

  it('elige el tramo más corto que cabe', () => {
    const unit = (days: number, mobile: boolean) => bucketUnit(0, days * DAY, mobile);
    expect([7, 15, 30, 90, 2000].map(d => unit(d, false))).toEqual(['hour', 'day', 'day', 'day', 'month']);
    expect([1, 7, 30, 90, 400].map(d => unit(d, true))).toEqual(['hour', 'sixHours', 'day', 'week', 'month']);
  });

  it('las marcas de fecha caen en el centro de cada día', () => {
    const { ticks, unit } = bucketTicks(Date.parse('2026-12-03T23:00:00Z'), Date.parse('2027-01-02T23:00:00Z'), 7);
    expect(unit).toBe('day');
    expect(ticks.length).toBeGreaterThan(4);
    for (const tick of ticks) expect(clockHour(tick)).toBe(12);
  });

  it('«Por horas» solo con mediciones a horas variadas', () => {
    const every = (hours: number[]) => Array.from({ length: 10 }, (_, d) => hours.map(h => ({ timestamp: Date.UTC(2026, 0, 1 + d, h) }))).flat();
    expect(hasVariedHours(every([8, 20]))).toBe(false);
    expect(hasVariedHours(every([7, 13, 21]))).toBe(true);
    expect(hasVariedHours(every([7, 13, 21]).slice(0, 6))).toBe(false);
  });
});
