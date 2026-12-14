/** Sin conectarse durante más de un día, se da por desconectada. */
const OFFLINE_MS = 24 * 60 * 60_000;

export const isOffline = (lastSeenAt: string | null, now = Date.now()) =>
  !!lastSeenAt && now - Date.parse(lastSeenAt) > OFFLINE_MS;

/** «hace 4 minutos», «ayer»… en el idioma de la app. */
export function ago(date: string, locale: string, now = Date.now()): string {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const minutes = Math.round((Date.parse(date) - now) / 60_000);
  if (Math.abs(minutes) < 60) return format.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return format.format(hours, 'hour');
  return format.format(Math.round(hours / 24), 'day');
}
