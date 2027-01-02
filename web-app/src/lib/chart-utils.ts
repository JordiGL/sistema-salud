import { APP_TIME_ZONE } from '@/config/time';
import { eventColorVar } from '@/lib/event-colors';
import { toAppDateTime } from '@/lib/app-time';

/** Convierte un campo opcional del registro en número, o null si no hay valor. */
export const numeric = (value: unknown): number | null =>
  value === null || value === undefined || value === '' || isNaN(Number(value)) ? null : Number(value);

export interface YScale {
  /** Recorrido mínimo del eje: variaciones pequeñas no deben parecer enormes. */
  minSpan: number;
  /** Valor máximo posible (100 en la saturación). */
  max?: number;
  /** El eje empieza en 0: la altura es proporcional al valor. */
  fromZero?: boolean;
}

/**
 * Eje Y ajustado a los datos y a los límites que quedan cerca (los lejanos solo
 * aplastarían la línea), con extremos redondos y sin bajar de 0.
 */
export function fitDomain(values: number[], limits: number[], { minSpan, max = Infinity, fromZero }: YScale): [number, number] | ['auto', 'auto'] {
  if (values.length === 0) return ['auto', 'auto'];
  const dataLow = Math.min(...values);
  const dataHigh = Math.max(...values);
  const reach = Math.max(dataHigh - dataLow, minSpan) / 2;
  const near = limits.filter(l => l >= dataLow - reach && l <= dataHigh + reach);
  let low = Math.min(dataLow, ...near);
  let high = Math.max(dataHigh, ...near);

  const margin = Math.max((high - low) * 0.08, (minSpan - (high - low)) / 2);
  low -= margin;
  high += margin;
  // Lo que no cabe por un extremo se gana por el otro.
  if (high > max) { low -= high - max; high = max; }
  if (low < 0) { high = Math.min(max, high - low); low = 0; }
  if (fromZero) low = 0;

  // Dos pasadas: al redondear puede crecer el recorrido y cambiar el paso de las marcas,
  // y los extremos deben coincidir con una de ellas.
  for (let pass = 0; pass < 2; pass++) {
    const step = niceStep(high - low);
    low = Math.max(0, Math.floor(low / step) * step);
    high = Math.min(max, Math.ceil(high / step) * step);
  }
  return [low, high];
}

/** Paso redondo (1, 2, 5, 10…) para unas diez marcas como mucho. */
function niceStep(range: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(range / 10));
  return ([1, 2, 5, 10].find(m => m * magnitude >= range / 10) ?? 10) * magnitude;
}

const DAY_MS = 86_400_000;

/** A partir de cuántos días el eje de fechas marca meses en vez de días. */
const MONTHS_FROM_DAYS = 100;

/**
 * Marcas del eje de fechas, como mucho `count`: el principio de cada mes en periodos
 * largos; si no, instantes repartidos entre el primer y el último registro.
 */
export function dateTicks(start: number, end: number, count: number): { ticks: number[]; unit: 'month' | 'day' | 'time' } {
  const days = (end - start) / DAY_MS;
  if (days > MONTHS_FROM_DAYS) {
    const months: number[] = [];
    const from = new Date(start);
    for (let i = 0; ; i++) {
      // Mediodía UTC del día 1: es el mismo día en la zona de la app.
      const month = Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1, 12);
      if (month > end) break;
      if (month >= start) months.push(month);
    }
    const every = Math.ceil(months.length / count);
    return { ticks: months.filter((_, i) => i % every === 0), unit: 'month' };
  }
  if (end <= start) return { ticks: [start], unit: 'day' };
  const unit = days < 2 ? 'time' : 'day';
  const total = unit === 'day' ? Math.min(count, Math.floor(days) + 1) : count;
  return { ticks: Array.from({ length: total }, (_, i) => Math.round(start + ((end - start) * i) / (total - 1))), unit };
}

/** Hora del día (0-23) en la zona de la app, no en la del navegador. */
export const hourInAppZone = (date: string | Date): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(new Date(date)),
  );

/** Si un registro entra en la franja: todo el día, mañana (antes de las 12) o tarde. */
export const inTimeOfDay = (createdAt: string, timeOfDay: '24h' | 'am' | 'pm'): boolean =>
  timeOfDay === '24h' || (timeOfDay === 'am') === hourInAppZone(createdAt) < 12;

/** Días que abarca cada media de la línea de tendencia. */
export const TREND_DAYS = 14;

/**
 * Media móvil por tiempo, no por número de registros: cada instante promedia los valores
 * a menos de la mitad de `days`. Los instantes van ordenados; los nulos no cuentan.
 */
export function movingAverage(points: { timestamp: number; value: number | null }[], days: number): (number | null)[] {
  const half = (days * DAY_MS) / 2;
  let from = 0;
  let to = 0;
  let sum = 0;
  let count = 0;
  const add = (value: number | null, sign: 1 | -1) => {
    if (value === null) return;
    sum += sign * value;
    count += sign;
  };
  return points.map(({ timestamp }) => {
    while (to < points.length && points[to].timestamp <= timestamp + half) add(points[to++].value, 1);
    while (points[from].timestamp < timestamp - half) add(points[from++].value, -1);
    return count === 0 ? null : Math.round((sum / count) * 10) / 10;
  });
}

/** Puntos que caben dibujados sin pisarse: en móvil muchos menos que en escritorio. */
export const MAX_DOTS = { mobile: 40, desktop: 200 };
/** Lo mismo para las barras de tensión, que ocupan más. */
export const MAX_BARS = { mobile: 40, desktop: 90 };

/** Con demasiados puntos para el ancho: puntos sueltos y línea de tendencia. */
export const isDenseChart = (points: number, mobile: boolean, max = MAX_DOTS) =>
  points > (mobile ? max.mobile : max.desktop);

/**
 * Separa las posiciones que quedan a menos de `gap`, moviéndolas lo menos posible y sin cambiar su
 * orden. Si no caben entre `min` y `max`, el hueco se encoge para que quepan.
 */
export function spreadApart(positions: number[], gap: number, min: number, max: number): number[] {
  const n = positions.length;
  if (n < 2) return positions;
  const step = Math.min(gap, (max - min) / (n - 1));
  // Sin el hueco, basta con que no bajen: las que bajarían se juntan en su media.
  const groups: { sum: number; count: number }[] = [];
  positions.forEach((position, i) => {
    let group = { sum: position - i * step, count: 1 };
    while (groups.length > 0) {
      const previous = groups[groups.length - 1];
      if (previous.sum / previous.count <= group.sum / group.count) break;
      groups.pop();
      group = { sum: previous.sum + group.sum, count: previous.count + group.count };
    }
    groups.push(group);
  });
  const top = max - (n - 1) * step;
  return groups
    .flatMap(({ sum, count }) => Array<number>(count).fill(Math.min(top, Math.max(min, sum / count))))
    .map((base, i) => base + i * step);
}

/**
 * Color de un tipo de evento: la variable `--event-*`, que cambia con el tema. Las de serie
 * están en globals.css y las elegidas por el perfil las pone OptionsProvider (event-colors.ts).
 */
export const eventColor = (type?: string) =>
  type ? `var(${eventColorVar(type)}, var(--chart-event))` : 'var(--chart-event)';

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
  const step = niceStep(range);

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
