import { EXTRA_KEYS, EXTRA_MEASURES } from './extra-measures';
import { ApiError, getCurrentContext, type MetricInput, type EventInput } from './api';
import { APP_TIME_ZONE } from '@/config/time';

/** De quién es un pendiente: la cuenta que lo hizo y el perfil al que va. */
interface Owner {
  /** Sin ellos: guardado antes de que hubiera perfiles; es de quien entre y va a su perfil. */
  userId?: string;
  profileId?: string;
}

/** Registro o evento guardado sin conexión, pendiente de enviar a la API. */
export type PendingItem =
  | ({ id: string; kind: 'metric'; data: MetricInput } & Owner)
  | ({ id: string; kind: 'event'; data: EventInput } & Owner);

type NewPendingItem =
  | { kind: 'metric'; data: MetricInput }
  | { kind: 'event'; data: EventInput };

const STORAGE_KEY = 'pending_entries';
/** Registros que la API ha rechazado: no se reintentan, pero no se borran. */
const REJECTED_KEY = 'rejected_entries';
/** Evento del navegador que avisa de que la cola ha cambiado. */
export const QUEUE_CHANGED = 'offline-queue:changed';

function read(key: string): PendingItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
}

/**
 * true si el pendiente es de la cuenta con la sesión abierta. Los de otra cuenta (cuya
 * sesión caducó en este dispositivo) no se muestran ni se envían: esperan a que vuelva.
 */
function isMine(item: PendingItem): boolean {
  const { userId } = getCurrentContext();
  return !userId || !item.userId || item.userId === userId;
}

/** Pendientes de la cuenta con la sesión abierta. */
export function getPending(): PendingItem[] {
  return read(STORAGE_KEY).filter(isMine);
}

function save(items: PendingItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(QUEUE_CHANGED));
}

/** Guarda el pendiente con la cuenta y el perfil actuales. */
export function enqueue(item: NewPendingItem) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { userId, profileId } = getCurrentContext();
  const owner: Owner = {
    ...(userId ? { userId } : {}),
    ...(profileId ? { profileId } : {}),
  };
  save([...read(STORAGE_KEY), { ...item, ...owner, id } as PendingItem]);
}

/**
 * La API ha leído el registro y no lo acepta: reintentarlo daría siempre el mismo error.
 * 403/404: la cuenta ya no puede escribir en ese perfil (o ya no tiene acceso).
 */
const isRejection = (error: unknown) =>
  error instanceof ApiError && [400, 403, 404, 409, 422].includes(error.status);

function keepRejected(item: PendingItem) {
  localStorage.setItem(REJECTED_KEY, JSON.stringify([...read(REJECTED_KEY), item]));
}

/**
 * Envía los pendientes en orden. Los que la API rechaza se apartan y se sigue con el resto.
 * Con cualquier otro fallo (sin conexión, sesión caducada, error del servidor) se detiene
 * para no perder nada. Devuelve cuántos se han enviado y cuáles se han rechazado.
 */
export async function flushPending(
  send: (item: PendingItem) => Promise<unknown>,
): Promise<{ sent: number; rejected: PendingItem[] }> {
  let sent = 0;
  const rejected: PendingItem[] = [];
  for (const item of getPending()) {
    try {
      await send(item);
      sent++;
    } catch (error) {
      if (!isRejection(error)) break;
      keepRejected(item);
      rejected.push(item);
    }
    save(read(STORAGE_KEY).filter(p => p.id !== item.id));
  }
  return { sent, rejected };
}

/**
 * Al cerrar sesión: borra los pendientes y los rechazados de esa cuenta. Los de otras
 * cuentas se quedan hasta que vuelvan a entrar.
 */
export function clearPending() {
  if (typeof window === 'undefined') return;
  const others = (key: string) => read(key).filter(item => !isMine(item));
  const rejected = others(REJECTED_KEY);
  if (rejected.length) localStorage.setItem(REJECTED_KEY, JSON.stringify(rejected));
  else localStorage.removeItem(REJECTED_KEY);
  save(others(STORAGE_KEY));
}

/** Texto corto con la fecha y los valores de un registro, para poder volver a introducirlo. */
export function describeItem(item: PendingItem): string {
  const when = item.kind === 'metric' ? item.data.createdAt : item.data.date;
  const date = when
    ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: APP_TIME_ZONE }).format(new Date(when))
    : '';
  // Abreviaturas que valen igual en castellano y catalán.
  const labelled = (label: string, value: unknown, unit = '') =>
    value === undefined || value === null || value === '' ? '' : `${label} ${value}${unit}`.trim();
  const values =
    item.kind === 'metric'
      ? [
          labelled('TA', item.data.bloodPressure),
          labelled('FC', item.data.pulse),
          labelled('SpO2', item.data.spo2, '%'),
          labelled('CA125', item.data.ca125),
          labelled('', item.data.weight, ' kg'),
          ...EXTRA_KEYS.map((key) => labelled(key, item.data[key], ` ${EXTRA_MEASURES[key].unit}`)),
          item.data.notes,
        ]
      : [item.data.notes];
  return [date, ...values].filter(Boolean).join(' · ');
}
