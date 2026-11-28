'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { metricApi } from '@/lib/api';
import { flushPending, getPending, QUEUE_CHANGED, PendingItem } from '@/lib/offline-queue';

const send = (item: PendingItem) =>
  item.kind === 'metric' ? metricApi.create(item.data) : metricApi.createEvent(item.data);

/**
 * Envía los registros guardados sin conexión cuando vuelve la red (y al cargar la página).
 * Devuelve si hay conexión y cuántos pendientes quedan.
 */
export function useOfflineSync(onSynced: () => void) {
  const t = useTranslations('Offline');
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const syncing = useRef(false);

  const sync = useCallback(async () => {
    if (syncing.current || !navigator.onLine || getPending().length === 0) return;
    syncing.current = true;
    try {
      const sent = await flushPending(send);
      if (sent > 0) {
        toast.success(t('synced', { count: sent }));
        onSynced();
      }
    } finally {
      syncing.current = false;
    }
  }, [onSynced, t]);

  useEffect(() => {
    const updateCount = () => setPendingCount(getPending().length);
    const goOnline = () => {
      setIsOnline(true);
      sync();
    };
    const goOffline = () => setIsOnline(false);

    setIsOnline(navigator.onLine);
    updateCount();
    sync();

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener(QUEUE_CHANGED, updateCount);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener(QUEUE_CHANGED, updateCount);
    };
  }, [sync]);

  return { isOnline, pendingCount };
}
