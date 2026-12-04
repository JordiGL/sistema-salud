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

/** Posición (0 a 1) de un instante en el eje de fechas; con un solo instante, en el centro. */
export const timePosition = (timestamp: number, start: number, end: number): number =>
  end <= start ? 0.5 : Math.min(1, Math.max(0, (timestamp - start) / (end - start)));

/** Marcas a menos de `reach` de la más cercana a `target`: así las que se pisan salen juntas. */
export function eventsNear<T extends { position: number }>(items: T[], target: number, reach: number): T[] {
  const closest = [...items].sort((a, b) => Math.abs(a.position - target) - Math.abs(b.position - target))[0];
  if (!closest || Math.abs(closest.position - target) > reach) return [];
  return items.filter(item => Math.abs(item.position - closest.position) <= reach / 2);
}

/** Eventos del mismo día (hora de Madrid), en orden: comparten un solo cuadrado en la franja. */
export function groupByDay<T extends { date: string }>(events: T[]): { day: string; timestamp: number; events: T[] }[] {
  const days = new Map<string, T[]>();
  for (const event of [...events].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) {
    const { date: day } = toAppDateTime(new Date(event.date));
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  return [...days.entries()].map(([day, group]) => ({ day, timestamp: Date.parse(group[0].date), events: group }));
}

/** Relleno de un cuadrado: a partes iguales entre los colores (mitad y mitad, tercios…). */
export const splitFill = (colors: string[]): string => {
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  const stops = colors.map((color, i) => `${color} ${Math.round(i * step)}% ${Math.round((i + 1) * step)}%`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
};

/** Marcas del eje vertical: números redondos, unos diez como mucho. */
export function axisTicks(min: number, max: number): number[] {
  const range = max - min;
  if (!(range > 0)) return [min];
  const magnitude = 10 ** Math.floor(Math.log10(range / 10));
  const step = ([1, 2, 5, 10].find(m => m * magnitude >= range / 10) ?? 10) * magnitude;

  const marks: number[] = [];
  for (let i = Math.ceil(min / step); i * step <= max + step / 1000; i++) marks.push(Number((i * step).toFixed(6)));
  return marks;
}

/**
 * Límites que llevan su número a la derecha: los que entran en el eje y, entre dos casi
 * iguales (menos del 3 % del rango), solo el de alerta.
 */
export function labelledLimits<T extends { y: number; level: 'warning' | 'danger' }>(min: number, max: number, limits: T[]): T[] {
  const shown: T[] = [];
  for (const limit of [...limits].sort((a, b) => Number(b.level === 'danger') - Number(a.level === 'danger'))) {
    const inside = limit.y >= min && limit.y <= max;
    if (inside && !shown.some(other => Math.abs(other.y - limit.y) < (max - min) * 0.03)) shown.push(limit);
  }
  return shown;
}
