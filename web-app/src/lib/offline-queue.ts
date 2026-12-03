import { ApiError, type MetricInput, type EventInput } from './api';
import { APP_TIME_ZONE } from '@/config/time';

/** Registro o evento guardado sin conexión, pendiente de enviar a la API. */
export type PendingItem =
  | { id: string; kind: 'metric'; data: MetricInput }
  | { id: string; kind: 'event'; data: EventInput };

type NewPendingItem =
  | { kind: 'metric'; data: MetricInput }
  | { kind: 'event'; data: EventInput };

const STORAGE_KEY = 'pending_entries';
/** Registros que la API ha rechazado: no se reintentan, pero no se borran. */
const REJECTED_KEY = 'rejected_entries';
/** Evento del navegador que avisa de que la cola ha cambiado. */
export const QUEUE_CHANGED = 'offline-queue:changed';

export function getPending(): PendingItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function save(items: PendingItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(QUEUE_CHANGED));
}

export function enqueue(item: NewPendingItem) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  save([...getPending(), { ...item, id } as PendingItem]);
}

/** La API ha leído el registro y no lo acepta: reintentarlo daría siempre el mismo error. */
const isRejection = (error: unknown) =>
  error instanceof ApiError && (error.status === 400 || error.status === 422);

function keepRejected(item: PendingItem) {
  const previous: PendingItem[] = JSON.parse(localStorage.getItem(REJECTED_KEY) || '[]');
  localStorage.setItem(REJECTED_KEY, JSON.stringify([...previous, item]));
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
    save(getPending().filter(p => p.id !== item.id));
  }
  return { sent, rejected };
}

/** Vacía la cola y los rechazados (al cerrar sesión: eran de esa sesión). */
export function clearPending() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(REJECTED_KEY);
  save([]);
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
          labelled('', item.data.weight, ' kg'),
          labelled('CA125', item.data.ca125),
          item.data.notes,
        ]
      : [item.data.notes];
  return [date, ...values].filter(Boolean).join(' · ');
}
