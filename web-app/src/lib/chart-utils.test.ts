import { describe, it, expect } from 'vitest';
import { hourInAppZone, inTimeOfDay, axisTicks, labelledLimits, eventsNear, timePosition, groupByDay, splitFill, numeric, fitDomain, dateTicks, movingAverage, isDenseChart, spreadApart } from './chart-utils';

describe('numeric', () => {
  it('convierte valores válidos y devuelve null en los vacíos', () => {
    expect(numeric(72)).toBe(72);
    expect(numeric('61.5')).toBe(61.5);
    expect(numeric(0)).toBe(0);
    expect(numeric(null)).toBeNull();
    expect(numeric(undefined)).toBeNull();
    expect(numeric('')).toBeNull();
    expect(numeric('abc')).toBeNull();
  });
});

describe('fitDomain', () => {
  it('se ajusta a los datos y a los límites cercanos, con extremos redondos', () => {
    expect(fitDomain([75, 82, 128, 143], [90, 139, 160], { minSpan: 40 })).toEqual([60, 180]);
    // Un límite muy lejano no aplasta la línea.
    expect(fitDomain([70, 80], [200], { minSpan: 40 })).toEqual([55, 95]);
  });

  it('no pasa del máximo posible ni esconde valores muy bajos', () => {
    expect(fitDomain([96, 99], [92, 88], { minSpan: 10, max: 100 })).toEqual([90, 100]);
    expect(fitDomain([84, 98], [92], { minSpan: 10, max: 100 })[0]).toBeLessThanOrEqual(84);
  });

  it('puede empezar siempre en 0', () => {
    expect(fitDomain([18, 33], [35], { minSpan: 20, fromZero: true })).toEqual([0, 40]);
  });

  it('no baja de 0 y usa auto si no hay datos', () => {
    expect(fitDomain([2, 4], [], { minSpan: 20 })[0]).toBe(0);
    expect(fitDomain([], [35], { minSpan: 20 })).toEqual(['auto', 'auto']);
  });
});

describe('dateTicks', () => {
  const at = (iso: string) => Date.parse(iso);

  it('en periodos largos marca el principio de los meses, sin pasarse', () => {
    const { ticks, unit } = dateTicks(at('2026-06-10T08:00:00Z'), at('2026-12-04T08:00:00Z'), 4);
    expect(unit).toBe('month');
    expect(ticks.map(t => new Date(t).toISOString().slice(0, 10))).toEqual(['2026-07-01', '2026-09-01', '2026-11-01']);
  });

  it('en periodos cortos reparte las marcas, con la primera y la última fecha', () => {
    const start = at('2026-11-01T08:00:00Z');
    const end = at('2026-11-30T08:00:00Z');
    const { ticks, unit } = dateTicks(start, end, 4);
    expect(unit).toBe('day');
    expect(ticks).toHaveLength(4);
    expect([ticks[0], ticks[3]]).toEqual([start, end]);
  });

  it('dentro de un día usa horas, y con un solo registro una marca', () => {
    expect(dateTicks(at('2026-11-01T08:00:00Z'), at('2026-11-01T20:00:00Z'), 4).unit).toBe('time');
    expect(dateTicks(5, 5, 4).ticks).toEqual([5]);
  });
});

describe('franja horaria (hora de Madrid, sea cual sea la zona del navegador)', () => {
  it('usa la hora de la app', () => {
    // 10:30 UTC en invierno = 11:30 en Madrid; 11:30 UTC = 12:30.
    expect(hourInAppZone('2026-01-15T10:30:00Z')).toBe(11);
    expect(hourInAppZone('2026-01-15T11:30:00Z')).toBe(12);
    // Verano: UTC+2.
    expect(hourInAppZone('2026-07-15T21:30:00Z')).toBe(23);
    expect(hourInAppZone('2026-07-15T22:30:00Z')).toBe(0);
  });

  it('mañana antes de las 12, tarde desde las 12, 24h todo', () => {
    const morning = '2026-01-15T10:59:00Z'; // 11:59 Madrid
    const noon = '2026-01-15T11:00:00Z'; // 12:00 Madrid
    expect(inTimeOfDay(morning, 'am')).toBe(true);
    expect(inTimeOfDay(morning, 'pm')).toBe(false);
    expect(inTimeOfDay(noon, 'am')).toBe(false);
    expect(inTimeOfDay(noon, 'pm')).toBe(true);
    expect(inTimeOfDay(noon, '24h')).toBe(true);
  });
});

describe('línea de tendencia', () => {
  const day = (n: number) => n * 86_400_000;

  it('promedia por días e ignora los nulos', () => {
    const points = [
      { timestamp: day(0), value: 120 },
      { timestamp: day(4), value: 131 },
      { timestamp: day(8), value: null },
      { timestamp: day(30), value: 100 },
      { timestamp: day(60), value: null },
    ];
    expect(movingAverage(points, 10)).toEqual([125.5, 125.5, 131, 100, null]);
  });

});

describe('isDenseChart', () => {
  it('en móvil pasa a tendencia mucho antes que en escritorio', () => {
    expect(isDenseChart(134, true)).toBe(true);
    expect(isDenseChart(134, false)).toBe(false);
    expect(isDenseChart(40, true)).toBe(false);
    expect(isDenseChart(201, false)).toBe(true);
  });
});

describe('franja de eventos', () => {
  it('coloca cada instante entre el principio y el final del eje', () => {
    expect(timePosition(150, 100, 200)).toBe(0.5);
    expect(timePosition(50, 100, 200)).toBe(0);
    expect(timePosition(100, 100, 100)).toBe(0.5);
  });

  it('devuelve juntas las marcas que se pisan, y nada si se señala lejos', () => {
    const items = [{ position: 0.1 }, { position: 0.11 }, { position: 0.6 }];
    expect(eventsNear(items, 0.12, 0.05)).toEqual([items[0], items[1]]);
    expect(eventsNear(items, 0.6, 0.05)).toEqual([items[2]]);
    expect(eventsNear(items, 0.35, 0.05)).toEqual([]);
  });
});

describe('eventos del mismo día', () => {
  it('los agrupa por día de Madrid, en orden', () => {
    // Las 23:30 UTC en invierno ya son el día siguiente en Madrid.
    const groups = groupByDay([
      { date: '2026-01-11T09:00:00Z' },
      { date: '2026-01-10T23:30:00Z' },
      { date: '2026-01-10T12:00:00Z' },
    ]);
    expect(groups.map(g => [g.day, g.events.length])).toEqual([['2026-01-10', 1], ['2026-01-11', 2]]);
    expect(groups[1].timestamp).toBe(Date.parse('2026-01-10T23:30:00Z'));
  });

  it('reparte el cuadrado a partes iguales', () => {
    expect(splitFill(['red'])).toBe('red');
    expect(splitFill(['red', 'blue'])).toBe('linear-gradient(90deg, red 0% 50%, blue 50% 100%)');
  });
});

describe('marcas del eje vertical', () => {
  const warning = (y: number) => ({ y, level: 'warning' as const });
  const danger = (y: number) => ({ y, level: 'danger' as const });

  it('usa números redondos', () => {
    expect(axisTicks(40, 200)).toEqual([40, 60, 80, 100, 120, 140, 160, 180, 200]);
    expect(axisTicks(90, 100)).toEqual([90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100]);
    expect(axisTicks(0, 42)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40]);
  });

  it('rotula los límites que entran y, de dos casi iguales, la alerta', () => {
    expect(labelledLimits(0, 100, [warning(50), danger(51), danger(300), warning(80)]).map(l => l.y)).toEqual([51, 80]);
  });
});

describe('barras que se pisan', () => {
  const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);

  it('no mueve las que ya están separadas', () => {
    expect(spreadApart([0, 20, 50], 10, 0, 100)).toEqual([0, 20, 50]);
  });

  it('separa tres tomas seguidas alrededor de su sitio, sin mover las demás', () => {
    expect(spreadApart([0, 50, 50, 50, 100], 10, 0, 100)).toEqual([0, 40, 50, 60, 100]);
  });

  it('no se salen del eje ni cambian de orden', () => {
    const result = spreadApart([0, 1, 2, 99, 100], 10, 0, 100);
    expect(result[0]).toBeGreaterThanOrEqual(0);
    expect(result[4]).toBeLessThanOrEqual(100);
    for (const gap of gaps(result)) expect(gap).toBeGreaterThanOrEqual(10 - 1e-9);
  });

  it('si no caben, el hueco se encoge', () => {
    const result = spreadApart(Array<number>(11).fill(50), 20, 0, 100);
    expect(result[0]).toBeCloseTo(0);
    expect(result[10]).toBeCloseTo(100);
  });
});
