'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { useMeasures } from '@/components/measures-provider';
import { useCurrentProfile } from '@/components/profiles/profile-context';
import { customMeasuresApi, measuresApi, metricApi } from '@/lib/api';
import type { CustomMeasure } from '@/lib/custom-measures';
import type { ProfileMeasure } from '@/lib/measures';
import type { HealthEvent, Metric } from '@/types/metrics';

export interface ProfileData {
  measures: readonly ProfileMeasure[];
  custom: readonly CustomMeasure[];
  metrics: readonly Metric[];
  events: readonly HealthEvent[];
}

/**
 * Lo que tiene el perfil en el que se va a guardar, recién pedido: con ello se sabe qué medidas
 * lleva y qué hay ya apuntado. Sin conexión, del perfil abierto se conocen al menos las medidas:
 * se puede repasar, pero no guardar.
 */
export function useProfileData(profileId: string | undefined) {
  const measures = useMeasures();
  const { custom } = useCustomMeasures();
  const isOpen = useCurrentProfile()?.id === profileId;
  const [attempt, setAttempt] = useState(0);
  const request = `${profileId}/${attempt}`;
  const [loaded, setLoaded] = useState<{ request: string; data: ProfileData | null } | null>(null);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    Promise.all([
      measuresApi.get(profileId),
      customMeasuresApi.list(profileId),
      // Sin las de una base, que son miles y no son análisis.
      metricApi.getAll({ deviceDays: 1 }, profileId),
      metricApi.getEvents(undefined, profileId),
    ])
      .then(([measures, custom, metrics, events]) => !cancelled && setLoaded({ request, data: { measures, custom, metrics, events } }))
      .catch(() => !cancelled && setLoaded({ request, data: null }));
    return () => {
      cancelled = true;
    };
  }, [profileId, request]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = loaded?.request === request ? loaded : null;
  const failed = current !== null && current.data === null;

  // Al volver la conexión se pide otra vez, sin tener que pulsar nada.
  useEffect(() => {
    if (!failed) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed, retry]);

  const offline = useMemo<ProfileData>(() => ({ measures, custom, metrics: [], events: [] }), [measures, custom]);
  return { data: current?.data ?? (failed && isOpen ? offline : null), failed, retry };
}
