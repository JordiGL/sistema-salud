'use client';

import { createContext, useContext } from 'react';
import type { Profile } from '@/types/profile';

interface ProfileContextValue {
  /** Perfil abierto. */
  profile: Profile | null;
  /** Todos los perfiles a los que tiene acceso la cuenta. */
  profiles: Profile[];
}

// Sin proveedor (p. ej. en los tests de componentes): como si se pudiera editar.
const ProfileContext = createContext<ProfileContextValue>({ profile: null, profiles: [] });

export function ProfileProvider({ profile, profiles, children }: ProfileContextValue & { children: React.ReactNode }) {
  return <ProfileContext.Provider value={{ profile, profiles }}>{children}</ProfileContext.Provider>;
}

export const useCurrentProfile = () => useContext(ProfileContext).profile;
export const useProfiles = () => useContext(ProfileContext).profiles;

/** Un lector solo ve: sin añadir, editar ni borrar. */
export function useCanEdit(): boolean {
  return useContext(ProfileContext).profile?.role !== 'viewer';
}
