import { describe, it, expect } from 'vitest';
import { hourInAppZone, inTimeOfDay, axisTicks, labelledLimits, eventsNear, timePosition, groupByDay, splitFill, numeric, paddedDomain, weekStart, weeklyAverages, isDenseChart } from './chart-utils';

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

describe('paddedDomain', () => {
  it('añade el margen y no baja de 0', () => {
    expect(paddedDomain(5)([60, 62.3])).toEqual([55, 68]);
    expect(paddedDomain(5)([2, 10])).toEqual([0, 15]);
  });

  it('usa auto si no hay datos', () => {
    expect(paddedDomain(5)([])).toEqual(['auto', 'auto']);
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

describe('medias semanales', () => {
  const at = (iso: string) => new Date(iso).getTime();

  it('la semana empieza el lunes, en hora de Madrid', () => {
    expect(weekStart(at('2026-11-30T10:00:00Z'))).toBe('2026-11-30'); // lunes
    expect(weekStart(at('2026-12-06T22:00:00Z'))).toBe('2026-11-30'); // domingo 23:00 en Madrid
    expect(weekStart(at('2026-12-06T23:30:00Z'))).toBe('2026-12-07'); // ya es lunes en Madrid
  });

  it('agrupa por semana, hace la media de cada serie e ignora los nulos', () => {
    const result = weeklyAverages([
      { timestamp: at('2026-11-30T08:00:00Z'), values: [120, 80] },
      { timestamp: at('2026-12-02T08:00:00Z'), values: [131, null] },
      { timestamp: at('2026-12-08T08:00:00Z'), values: [null, null] },
    ]);
    expect(result).toEqual([
      { week: '2026-11-30', count: 2, timestamp: at('2026-12-01T08:00:00Z'), values: [125.5, 80] },
      { week: '2026-12-07', count: 1, timestamp: at('2026-12-08T08:00:00Z'), values: [null, null] },
    ]);
  });
});

describe('isDenseChart', () => {
  it('en móvil quita los puntos mucho antes que en escritorio', () => {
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
