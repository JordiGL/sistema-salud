'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { optionsApi, type CustomOption, type CustomOptions, type OptionKind } from '@/lib/api';
import { eventColorCss } from '@/lib/event-colors';
import { CONTEXT_OPTIONS, EVENT_TYPES, LOCATION_OPTIONS, RETIRED_EVENT_TYPES } from '@/lib/options';
import { useCurrentProfile } from '@/components/profiles/profile-context';

const EMPTY: CustomOptions = { event: [], context: [], location: [], eventColors: {} };

interface OptionsContextValue {
  custom: CustomOptions;
  setCustom: (options: CustomOptions) => void;
}

// Sin proveedor (p. ej. en los tests de componentes): solo las de serie.
const OptionsContext = createContext<OptionsContextValue>({ custom: EMPTY, setCustom: () => {} });

/** Opciones propias del perfil abierto (tipos de evento, contextos y lugares que ha añadido el usuario). */
export function OptionsProvider({ children }: { children: React.ReactNode }) {
  const profile = useCurrentProfile();
  const profileId = profile?.id;
  const [loaded, setLoaded] = useState<{ profileId?: string; options: CustomOptions }>({ options: EMPTY });

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    optionsApi
      .get()
      .then((options) => !cancelled && setLoaded({ profileId, options }))
      .catch(() => undefined); // sin ellas, solo las de serie
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const setCustom = useCallback((options: CustomOptions) => setLoaded({ profileId, options }), [profileId]);
  // Las de otro perfil no se enseñan mientras llegan las de este.
  const custom = loaded.profileId === profileId ? loaded.options : EMPTY;
  const value = useMemo(() => ({ custom, setCustom }), [custom, setCustom]);
  // Los colores del perfil, uno por tema: como variables CSS, que ya cambian con el tema.
  const css = eventColorCss(custom);
  return (
    <OptionsContext.Provider value={value}>
      {css && <style>{css}</style>}
      {children}
    </OptionsContext.Provider>
  );
}

export interface OptionItem {
  /** Lo que se guarda en el registro. */
  key: string;
  label: string;
  color?: string;
}

/** Opciones de serie y propias, con su texto; para los desplegables solo las no archivadas. */
export function useOptions() {
  const t = useTranslations();
  const { custom, setCustom } = useContext(OptionsContext);

  return useMemo(() => {
    const fixed = (kind: OptionKind): OptionItem[] =>
      kind === 'event'
        ? EVENT_TYPES.map((key) => ({ key, label: t(`HealthEvents.types.${key}`) }))
        : (kind === 'context' ? CONTEXT_OPTIONS : LOCATION_OPTIONS).map((o) => {
            const path = `${kind === 'context' ? 'ContextOptions' : 'LocationOptions'}.${o.key}`;
            return { key: o.key, label: t.has(path) ? t(path) : o.value };
          });
    const own = (kind: OptionKind, archived: boolean): OptionItem[] =>
      custom[kind].filter((o: CustomOption) => archived || !o.archived).map((o) => ({ key: o.id, label: o.name, color: o.color }));

    /**
     * Desplegable: de serie y propias activas. `keep` añade la archivada que el registro aún
     * usa; con 'all' salen todas las archivadas también (filtros).
     */
    const choices = (kind: OptionKind, keep?: string | null) => [
      // Un tipo retirado solo sale si el registro lo usa o en los filtros.
      ...fixed(kind).filter((o) => kind !== 'event' || !RETIRED_EVENT_TYPES.includes(o.key) || keep === 'all' || o.key === keep),
      ...own(kind, true).filter((o) => keep === 'all' || o.key === keep || !custom[kind].find((c) => c.id === o.key)?.archived),
    ];
    /** Texto de una opción guardada, aunque esté archivada. */
    const label = (kind: OptionKind, key?: string | null): string => {
      if (!key) return '';
      return [...fixed(kind), ...own(kind, true)].find((o) => o.key === key)?.label ?? key;
    };
    const color = (kind: OptionKind, key?: string | null) =>
      key ? own(kind, true).find((o) => o.key === key)?.color : undefined;

    return { custom, setCustom, choices, label, color };
  }, [t, custom, setCustom]);
}
