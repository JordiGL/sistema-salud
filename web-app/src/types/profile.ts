/** Permiso de la cuenta sobre un perfil (ver api-app/src/profiles/business/roles.ts). */
export type ProfileRole = 'owner' | 'editor' | 'viewer';

/** Perfil (persona) al que tiene acceso la cuenta, con su permiso y sus avisos. */
export interface Profile {
  id: string;
  name: string;
  role: ProfileRole;
  alerts: boolean;
  reminders: boolean;
}
