import { describe, expect, it } from 'vitest';
import { fromAppDateTime, toAppDateTime } from './app-time';

// Los tests se ejecutan con cualquier zona en el sistema: el resultado tiene que ser
// siempre el de Madrid (UTC+1 en invierno, UTC+2 en verano).
describe('hora de la app (Madrid)', () => {
  it('muestra la fecha y hora de Madrid', () => {
    expect(toAppDateTime('2026-01-15T19:30:00Z')).toEqual({ date: '2026-01-15', time: '20:30' });
    expect(toAppDateTime('2026-07-15T22:30:00Z')).toEqual({ date: '2026-07-16', time: '00:30' });
  });

  it('convierte lo escrito en hora de Madrid al instante correcto', () => {
    expect(fromAppDateTime('2026-01-15', '20:30')).toBe('2026-01-15T19:30:00.000Z');
    expect(fromAppDateTime('2026-07-16', '00:30')).toBe('2026-07-15T22:30:00.000Z');
    expect(fromAppDateTime('2026-01-15')).toBe('2026-01-14T23:00:00.000Z');
  });

  it('ida y vuelta, también en los días de cambio de hora', () => {
    for (const iso of [
      '2026-03-29T00:30:00.000Z', // antes del cambio de marzo
      '2026-03-29T01:30:00.000Z', // después
      '2026-10-24T22:30:00.000Z', // la víspera del cambio de octubre
      '2026-10-25T02:30:00.000Z', // después (02:00-03:00 se repite: ambiguo, se evita)
      '2026-11-29T18:13:00.000Z',
    ]) {
      const { date, time } = toAppDateTime(iso);
      expect(fromAppDateTime(date, time)).toBe(iso);
    }
  });
});
