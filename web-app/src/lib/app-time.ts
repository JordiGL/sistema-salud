import { APP_TIME_ZONE } from '@/config/time';

/** Fecha (AAAA-MM-DD) y hora (HH:MM) de un instante en la zona de la app, como los campos date/time. */
export function toAppDateTime(value: string | Date): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Diferencia (ms) entre la hora de la app y UTC en un instante dado. */
function offsetAt(utcMs: number): number {
  const { date, time } = toAppDateTime(new Date(utcMs));
  return Date.parse(`${date}T${time}:00Z`) - Math.floor(utcMs / 60_000) * 60_000;
}

const DAY_MS = 86_400_000;
const dayOffsets = new Map<number, number>();

/** Como `offsetAt`, para miles de mediciones: dar formato a una fecha es lento y solo hace falta si ese día cambia la hora. */
function fastOffset(utcMs: number): number {
  const day = Math.floor(utcMs / DAY_MS);
  const [from, to] = [day, day + 1].map((d) => {
    const known = dayOffsets.get(d);
    if (known !== undefined) return known;
    const offset = offsetAt(d * DAY_MS);
    dayOffsets.set(d, offset);
    return offset;
  });
  return from === to ? from : offsetAt(utcMs);
}

/** Lo que marca el reloj de la app en un instante, en milisegundos y como si fuera UTC: para agrupar por horas y días. */
export const toAppClock = (utcMs: number): number => utcMs + fastOffset(utcMs);

/** Lo contrario de `toAppClock`. */
export const fromAppClock = (clockMs: number): number => clockMs - fastOffset(clockMs - fastOffset(clockMs));

/**
 * Instante (ISO, UTC) de una fecha y hora escritas en la zona de la app, sea cual sea
 * la zona del navegador. Ej.: "2026-01-15" "20:30" → "2026-01-15T19:30:00.000Z".
 */
export function fromAppDateTime(date: string, time = '00:00'): string {
  const asUtc = Date.parse(`${date}T${time || '00:00'}:00Z`);
  // Se corrige con la diferencia horaria de ese momento (cambia en verano e invierno).
  let result = asUtc - offsetAt(asUtc);
  result = asUtc - offsetAt(result);
  return new Date(result).toISOString();
}
