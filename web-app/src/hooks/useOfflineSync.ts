'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { metricApi } from '@/lib/api';
import { describeItem, flushPending, getPending, QUEUE_CHANGED, PendingItem } from '@/lib/offline-queue';

// Cada pendiente va al perfil en el que se hizo, aunque ahora se esté viendo otro.
const send = (item: PendingItem) =>
  item.kind === 'metric'
    ? metricApi.create(item.data, item.profileId)
    : metricApi.createEvent(item.data, item.profileId);

// Estado de la conexión y de la cola leído directamente del navegador.
const subscribeOnline = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

const subscribeQueue = (onChange: () => void) => {
  window.addEventListener(QUEUE_CHANGED, onChange);
  return () => window.removeEventListener(QUEUE_CHANGED, onChange);
};

/**
 * Envía los registros guardados sin conexión cuando vuelve la red (y al cargar la página).
 * Devuelve si hay conexión y cuántos pendientes quedan.
 */
export function useOfflineSync(onSynced: () => void) {
  const t = useTranslations('Offline');
  const isOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const pendingCount = useSyncExternalStore(subscribeQueue, () => getPending().length, () => 0);
  const syncing = useRef(false);

  const sync = useCallback(async () => {
    if (syncing.current || !navigator.onLine || getPending().length === 0) return;
    syncing.current = true;
    try {
      const { sent, rejected } = await flushPending(send);
      // No se cierra solo: lleva los valores para volver a introducirlos.
      for (const item of rejected) {
        toast.error(t('rejected'), { description: describeItem(item), duration: Infinity, closeButton: true });
      }
      if (sent > 0) {
        toast.success(t('synced', { count: sent }));
        onSynced();
      }
    } finally {
      syncing.current = false;
    }
  }, [onSynced, t]);

  // Intenta enviar al cargar y cada vez que vuelve la conexión.
  useEffect(() => {
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [sync]);

  return { isOnline, pendingCount };
}
