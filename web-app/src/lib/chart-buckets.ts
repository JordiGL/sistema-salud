// Agrupar mediciones por hora, día, semana o mes, y por hora del día. Siempre en hora de la app.
import { fromAppClock, toAppClock } from './app-time';
import { dateTicks } from './chart-utils';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type BucketUnit = 'hour' | 'sixHours' | 'day' | 'week' | 'month';

export interface Bucket<T> {
  /** Instantes en que empieza y acaba; por hora del día, las horas (8 y 9). */
  start: number;
  end: number;
  items: T[];
}

/** Hasta cuántos días de datos se agrupa por horas: más allá, cada día tapa al de al lado. */
const HOURS_UP_TO_DAYS = 8;
/** Barras que caben con sitio para verse y tocarse. */
const MAX_BUCKETS = { mobile: 45, desktop: 200 };

/** El tramo más corto con el que caben todas las barras. */
export function bucketUnit(start: number, end: number, mobile: boolean): BucketUnit {
  const days = (end - start) / DAY_MS;
  const max = mobile ? MAX_BUCKETS.mobile : MAX_BUCKETS.desktop;
  if (days <= HOURS_UP_TO_DAYS) return days * 24 <= max ? 'hour' : 'sixHours';
  if (days <= max) return 'day';
  return days / 7 <= max ? 'week' : 'month';
}

/** Dónde empieza y acaba el tramo de una hora de la app (`toAppClock`). */
function slotOf(clock: number, unit: BucketUnit): [number, number] {
  if (unit === 'month') {
    const date = new Date(clock);
    return [0, 1].map(i => Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + i, 1)) as [number, number];
  }
  if (unit === 'week') {
    // De lunes a domingo: el 1 de enero de 1970 fue jueves.
    const day = Math.floor(clock / DAY_MS);
    const monday = (Math.floor((day + 3) / 7) * 7 - 3) * DAY_MS;
    return [monday, monday + 7 * DAY_MS];
  }
  const size = unit === 'hour' ? HOUR_MS : unit === 'sixHours' ? 6 * HOUR_MS : DAY_MS;
  const start = Math.floor(clock / size) * size;
  return [start, start + size];
}

/** Las mediciones de cada tramo, en orden. Los tramos sin ninguna no salen. */
export function groupByUnit<T extends { timestamp: number }>(points: T[], unit: BucketUnit): Bucket<T>[] {
  const slots = new Map<number, Bucket<T>>();
  for (const point of points) {
    const [start, end] = slotOf(toAppClock(point.timestamp), unit);
    const slot = slots.get(start);
    if (slot) slot.items.push(point);
    else slots.set(start, { start: fromAppClock(start), end: fromAppClock(end), items: [point] });
  }
  return [...slots.values()].sort((a, b) => a.start - b.start);
}

/** Hora del día con decimales: las 8:30 son 8,5. */
export const clockHour = (timestamp: number): number => {
  const clock = toAppClock(timestamp);
  return (clock - Math.floor(clock / DAY_MS) * DAY_MS) / HOUR_MS;
};

/** Todos los días en uno: las mediciones de cada hora del día. */
export function groupByClock<T extends { timestamp: number }>(points: T[]): Bucket<T>[] {
  const hours = new Map<number, T[]>();
  for (const point of points) {
    const hour = Math.floor(clockHour(point.timestamp));
    hours.set(hour, [...(hours.get(hour) ?? []), point]);
  }
  return [...hours.entries()].sort(([a], [b]) => a - b).map(([hour, items]) => ({ start: hour, end: hour + 1, items }));
}

/** Con menos, «Por horas» no enseña nada. */
const MIN_FOR_CLOCK = 12;

/** Si hay mediciones a horas variadas: en tres de las cuatro partes del día (de seis en seis horas). */
export const hasVariedHours = (points: { timestamp: number }[]): boolean =>
  points.length >= MIN_FOR_CLOCK && new Set(points.map(p => Math.floor(clockHour(p.timestamp) / 6))).size >= 3;

/** Marcas del eje de fechas bajo las barras: cada una, en el centro de su día. */
export function bucketTicks(start: number, end: number, count: number): ReturnType<typeof dateTicks> {
  const days = (end - start) / DAY_MS;
  const spread = dateTicks(start, end, count);
  if (spread.unit === 'month' || days < 2) return spread;
  const first = Math.floor(toAppClock(start) / DAY_MS);
  const last = Math.floor(toAppClock(end - 1) / DAY_MS);
  const step = Math.ceil((last - first + 1) / count);
  const ticks = [];
  for (let day = first; day <= last; day += step) {
    const noon = fromAppClock((day + 0.5) * DAY_MS);
    if (noon >= start && noon <= end) ticks.push(noon);
  }
  return { ticks, unit: 'day' };
}
