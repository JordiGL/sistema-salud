import { APP_TIME_ZONE } from '@/config/time';
import { toAppDateTime } from '@/lib/app-time';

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

/** A partir de cuántos puntos la gráfica muestra medias semanales en vez de cada registro. */
export const MAX_CHART_POINTS = 365;

/** Lunes (AAAA-MM-DD, hora de Madrid) de la semana de un instante. */
export function weekStart(timestamp: number): string {
  const { date } = toAppDateTime(new Date(timestamp));
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/**
 * Medias semanales (de lunes a domingo, hora de Madrid) de varias series a la vez.
 * Cada punto queda en el instante medio de sus registros; los valores nulos no cuentan.
 */
export function weeklyAverages(
  points: { timestamp: number; values: (number | null)[] }[],
): { week: string; timestamp: number; values: (number | null)[]; count: number }[] {
  const groups = new Map<string, { timestamp: number; values: (number | null)[] }[]>();
  for (const point of points) {
    const week = weekStart(point.timestamp);
    groups.set(week, [...(groups.get(week) ?? []), point]);
  }
  return [...groups.entries()]
    .map(([week, group]) => ({
      week,
      count: group.length,
      timestamp: Math.round(group.reduce((sum, p) => sum + p.timestamp, 0) / group.length),
      values: group[0].values.map((_, i) => {
        const present = group.map((p) => p.values[i]).filter((v): v is number => v !== null);
        return present.length === 0
          ? null
          : Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 10) / 10;
      }),
    }))
    .sort((a, b) => a.timestamp - b.timestamp);
}

/** Puntos que caben dibujados sin pisarse: en móvil muchos menos que en escritorio. */
export const MAX_DOTS = { mobile: 40, desktop: 200 };

/** Con demasiados puntos para el ancho, se dibuja solo la línea. */
export const isDenseChart = (points: number, mobile: boolean) =>
  points > (mobile ? MAX_DOTS.mobile : MAX_DOTS.desktop);

/** Color de un tipo de evento (variables --event-* de globals.css, claro y oscuro). */
export const eventColor = (type?: string) =>
  type ? `var(--event-${type}, var(--chart-event))` : 'var(--chart-event)';
