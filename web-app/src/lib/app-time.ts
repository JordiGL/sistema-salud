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
