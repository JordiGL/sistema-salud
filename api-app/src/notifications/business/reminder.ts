// Recordatorio: aviso a una hora elegida si hace X días que no se registra ninguna medición.
import { BadRequestException } from '@nestjs/common';

export interface ReminderConfig {
  enabled: boolean;
  /** Días sin registros que tienen que pasar para avisar (1 = cada día que no haya registro). */
  everyDays: number;
  /** Hora de Madrid (0-23) a partir de la cual se avisa. */
  hour: number;
}

export const DEFAULT_REMINDER: ReminderConfig = {
  enabled: false,
  everyDays: 1,
  hour: 20,
};

export const MAX_REMINDER_DAYS = 30;

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Valida la configuración recibida; lanza 400 si no es correcta. */
export function parseReminderConfig(input: unknown): ReminderConfig {
  const value = (input ?? {}) as Record<string, unknown>;
  if (
    typeof value.enabled !== 'boolean' ||
    !isInt(value.everyDays, 1, MAX_REMINDER_DAYS) ||
    !isInt(value.hour, 0, 23)
  ) {
    throw new BadRequestException(
      `Recordatorio no válido: enabled (sí/no), everyDays (1-${MAX_REMINDER_DAYS}) y hour (0-23).`,
    );
  }
  return {
    enabled: value.enabled,
    everyDays: value.everyDays,
    hour: value.hour,
  };
}

const TIME_ZONE = 'Europe/Madrid';

/** Fecha (AAAA-MM-DD) y hora en Madrid. */
function madrid(date: Date): { day: string; hour: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
  };
}

/** Días de calendario (en Madrid) entre dos fechas. */
const daysBetween = (from: Date, to: Date): number =>
  Math.round(
    (Date.parse(madrid(to).day) - Date.parse(madrid(from).day)) / 86_400_000,
  );

/**
 * Si toca enviar el recordatorio ahora. Se cuenta desde el último registro o, si es más
 * reciente, desde el último recordatorio: así se repite cada X días mientras no se registre nada.
 * Se envía como mucho uno al día, a partir de la hora elegida (el programador puede retrasarse).
 */
export function isReminderDue({
  config,
  now,
  lastRecordAt,
  lastSentAt,
}: {
  config: ReminderConfig;
  now: Date;
  lastRecordAt: Date | null;
  lastSentAt: Date | null;
}): boolean {
  if (!config.enabled) return false;
  if (madrid(now).hour < config.hour) return false;
  if (lastSentAt && daysBetween(lastSentAt, now) === 0) return false;

  const candidates = [lastRecordAt, lastSentAt].filter(
    (d): d is Date => d !== null,
  );
  if (candidates.length === 0) return true;
  const since = new Date(Math.max(...candidates.map((d) => d.getTime())));
  return daysBetween(since, now) >= config.everyDays;
}
