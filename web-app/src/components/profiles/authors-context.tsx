'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getCurrentContext, profilesApi } from '@/lib/api';
import { useCurrentProfile } from './profile-context';

/** Quién es cada cuenta del perfil abierto; solo si lo comparten varias personas. */
const AuthorsContext = createContext<Map<string, string>>(new Map());

/**
 * Nombres de quienes tienen acceso al perfil abierto, para mostrar quién apuntó cada
 * registro. Con una sola persona no hace falta: siempre sería ella.
 */
export function AuthorsProvider({ children }: { children: React.ReactNode }) {
  const profile = useCurrentProfile();
  const [loaded, setLoaded] = useState<{ profileId: string; names: Map<string, string> } | null>(null);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    profilesApi
      .members(profile.id)
      .then((members) => {
        if (cancelled) return;
        const names = new Map<string, string>();
        if (members.length > 1) {
          for (const m of members) names.set(m.userId, m.name ?? m.email ?? '');
        }
        setLoaded({ profileId: profile.id, names });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const names = profile && loaded?.profileId === profile.id ? loaded.names : EMPTY;
  return <AuthorsContext.Provider value={names}>{children}</AuthorsContext.Provider>;
}

const EMPTY = new Map<string, string>();

/** Nombre de quien apuntó el registro, o null si no se sabe o el perfil no se comparte. */
export function useAuthorName(createdById?: string | null): string | null {
  const names = useContext(AuthorsContext);
  if (!createdById) return null;
  return names.get(createdById) || null;
}

/** Si el registro lo apuntó la propia cuenta. */
export const isMine = (createdById?: string | null) => !!createdById && createdById === getCurrentContext().userId;
