'use client';

import { createContext, useContext } from 'react';
import { useTranslations } from 'next-intl';
import { History } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { Button } from '@/components/ui/button';
import { DEVICE_HISTORY_DAYS } from '@/lib/constants';

/**
 * Al abrir, de las mediciones de una base solo se cargan las recientes (son las únicas que
 * crecen sin parar). Aquí se sabe cuántas faltan y se piden.
 */
interface OlderMetrics {
  /** Cuántas faltan por cargar. */
  count: number;
  loading: boolean;
  /** Carga todo y devuelve las mediciones; null si no se ha podido. */
  loadAll: () => Promise<Metric[] | null>;
}

const OlderMetricsContext = createContext<OlderMetrics>({ count: 0, loading: false, loadAll: async () => null });

export const OlderMetricsProvider = OlderMetricsContext.Provider;
export const useOlderMetrics = () => useContext(OlderMetricsContext);

/** Aviso de que faltan mediciones antiguas de la base, con el botón para traerlas. */
export function OlderMetricsNotice({ className = '' }: { className?: string }) {
  const t = useTranslations('History');
  const { count, loading, loadAll } = useOlderMetrics();
  if (count === 0) return null;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground ${className}`}>
      <p className="flex items-center gap-2">
        <History size={16} aria-hidden className="shrink-0" />
        {t('older', { count, days: DEVICE_HISTORY_DAYS })}
      </p>
      <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void loadAll()}>
        {t('loadAll')}
      </Button>
    </div>
  );
}
