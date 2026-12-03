import { describe, it, expect } from 'vitest';
import { hourInAppZone, inTimeOfDay, interpolate, numeric, paddedDomain, weekStart, weeklyAverages, isDenseChart } from './chart-utils';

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

describe('interpolate', () => {
  const points = [
    { timestamp: 100, value: 10 },
    { timestamp: 200, value: 20 },
    { timestamp: 400, value: 0 },
  ];

  it('interpola entre los dos registros vecinos', () => {
    expect(interpolate(points, 150)).toBe(15);
    expect(interpolate(points, 300)).toBe(10);
  });

  it('usa el primer o último valor fuera del rango', () => {
    expect(interpolate(points, 50)).toBe(10);
    expect(interpolate(points, 500)).toBe(0);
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
