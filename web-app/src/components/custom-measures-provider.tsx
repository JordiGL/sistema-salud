'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocale } from 'next-intl';
import { customMeasuresApi } from '@/lib/api';
import { inLocale, valueInfo, type CustomMeasure } from '@/lib/custom-measures';
import { useCurrentProfile } from '@/components/profiles/profile-context';

const EMPTY: readonly CustomMeasure[] = [];

interface CustomMeasuresValue {
  custom: readonly CustomMeasure[];
  setCustom: (measures: readonly CustomMeasure[]) => void;
}

// Sin proveedor (p. ej. en los tests de componentes): ninguna propia.
const CustomMeasuresContext = createContext<CustomMeasuresValue>({ custom: EMPTY, setCustom: () => {} });

/** Medidas propias del perfil abierto (archivadas incluidas: los registros antiguos las llevan). */
export function CustomMeasuresProvider({ children, onChange }: {
  children: React.ReactNode;
  /** Para quien está por encima (el título de la pantalla). */
  onChange?: (measures: readonly CustomMeasure[]) => void;
}) {
  const profileId = useCurrentProfile()?.id;
  const [loaded, setLoaded] = useState<{ profileId?: string; list: readonly CustomMeasure[] }>({ list: EMPTY });

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    customMeasuresApi
      .list()
      .then((list) => !cancelled && setLoaded({ profileId, list }))
      .catch(() => undefined); // sin ellas, solo las de serie
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const setCustom = useCallback((list: readonly CustomMeasure[]) => setLoaded({ profileId, list }), [profileId]);
  const locale = useLocale();
  const custom = useMemo(() => (loaded.profileId === profileId ? inLocale(loaded.list, locale) : EMPTY), [loaded, profileId, locale]);
  useEffect(() => onChange?.(custom), [custom, onChange]);
  const value = useMemo(() => ({ custom, setCustom }), [custom, setCustom]);
  return <CustomMeasuresContext.Provider value={value}>{children}</CustomMeasuresContext.Provider>;
}

export function useCustomMeasures(): CustomMeasuresValue {
  return useContext(CustomMeasuresContext);
}

/** Unidad, límites y umbrales de una medida de `values`. */
export function useValueInfo() {
  const { custom } = useCustomMeasures();
  return useCallback((key: string) => valueInfo(key, custom), [custom]);
}
