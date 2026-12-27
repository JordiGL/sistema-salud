'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { reportTemplatesApi, type ReportTemplate } from '@/lib/api';
import { useHasModule } from '@/components/modules-provider';
import { useCurrentProfile } from '@/components/profiles/profile-context';

const EMPTY: readonly ReportTemplate[] = [];
type Status = 'loading' | 'ready' | 'error';

interface ReportTemplatesValue {
  templates: readonly ReportTemplate[];
  status: Status;
  /** Cambia la lista a partir de la de ese momento. */
  change: (next: (list: readonly ReportTemplate[]) => readonly ReportTemplate[]) => void;
}

// Sin proveedor (p. ej. en los tests de componentes): ninguna.
const ReportTemplatesContext = createContext<ReportTemplatesValue>({ templates: EMPTY, status: 'ready', change: () => {} });

/** Plantillas de informe del perfil abierto: se crean en Ajustes y se eligen en la ventana «Informe». */
export function ReportTemplatesProvider({ children }: { children: React.ReactNode }) {
  const profileId = useCurrentProfile()?.id;
  const enabled = useHasModule('report');
  const [loaded, setLoaded] = useState<{ profileId?: string; list: readonly ReportTemplate[]; failed?: boolean }>({ list: EMPTY });

  useEffect(() => {
    if (!profileId || !enabled) return;
    let cancelled = false;
    reportTemplatesApi
      .list()
      .then((list) => !cancelled && setLoaded({ profileId, list }))
      .catch(() => !cancelled && setLoaded({ profileId, list: EMPTY, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [profileId, enabled]);

  const change = useCallback<ReportTemplatesValue['change']>(
    (next) => setLoaded((value) => (value.profileId === profileId ? { ...value, list: next(value.list) } : value)),
    [profileId],
  );
  const own = loaded.profileId === profileId;
  const value = useMemo<ReportTemplatesValue>(
    () => ({ templates: own ? loaded.list : EMPTY, status: !own ? 'loading' : loaded.failed ? 'error' : 'ready', change }),
    [own, loaded, change],
  );
  return <ReportTemplatesContext.Provider value={value}>{children}</ReportTemplatesContext.Provider>;
}

export function useReportTemplates(): ReportTemplatesValue {
  return useContext(ReportTemplatesContext);
}
