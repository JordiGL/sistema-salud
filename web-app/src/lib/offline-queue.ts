import type { MetricInput, EventInput } from './api';

/** Registro o evento guardado sin conexión, pendiente de enviar a la API. */
export type PendingItem =
  | { id: string; kind: 'metric'; data: MetricInput }
  | { id: string; kind: 'event'; data: EventInput };

type NewPendingItem =
  | { kind: 'metric'; data: MetricInput }
  | { kind: 'event'; data: EventInput };

const STORAGE_KEY = 'pending_entries';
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

/**
 * Envía los pendientes en orden. Se detiene en el primer fallo (sin conexión o sesión
 * caducada) para no perder nada. Devuelve cuántos se han enviado.
 */
export async function flushPending(send: (item: PendingItem) => Promise<unknown>): Promise<number> {
  let sent = 0;
  for (const item of getPending()) {
    try {
      await send(item);
    } catch {
      break;
    }
    save(getPending().filter(p => p.id !== item.id));
    sent++;
  }
  return sent;
}

/** Vacía la cola (al cerrar sesión: los pendientes eran de esa sesión). */
export function clearPending() {
  if (typeof window === 'undefined') return;
  save([]);
}
