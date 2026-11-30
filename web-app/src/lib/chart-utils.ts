import { APP_TIME_ZONE } from '@/config/time';

/** Convierte un campo opcional del registro en número, o null si no hay valor. */
export const numeric = (value: unknown): number | null =>
  value === null || value === undefined || value === '' || isNaN(Number(value)) ? null : Number(value);

/** Eje Y ajustado a los datos con un margen fijo por arriba y por abajo. */
export const paddedDomain =
  (padding: number) =>
  (values: number[]): [number | string, number | string] =>
    values.length === 0
      ? ['auto', 'auto']
      : [Math.floor(Math.max(0, Math.min(...values) - padding)), Math.ceil(Math.max(...values) + padding)];

/**
 * Valor de la línea en el instante `ts`, interpolando entre los registros vecinos.
 * `points` debe estar ordenado por timestamp y no estar vacío.
 */
export function interpolate(points: { timestamp: number; value: number }[], ts: number): number {
  const nextIdx = points.findIndex(p => p.timestamp > ts);
  if (nextIdx === 0) return points[0].value;
  if (nextIdx === -1) return points[points.length - 1].value;
  const p1 = points[nextIdx - 1];
  const p2 = points[nextIdx];
  const ratio = (ts - p1.timestamp) / (p2.timestamp - p1.timestamp);
  return p1.value + ratio * (p2.value - p1.value);
}

/** Hora del día (0-23) en la zona de la app, no en la del navegador. */
export const hourInAppZone = (date: string | Date): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(new Date(date)),
  );

/** Si un registro entra en la franja: todo el día, mañana (antes de las 12) o tarde. */
export const inTimeOfDay = (createdAt: string, timeOfDay: '24h' | 'am' | 'pm'): boolean =>
  timeOfDay === '24h' || (timeOfDay === 'am') === hourInAppZone(createdAt) < 12;
