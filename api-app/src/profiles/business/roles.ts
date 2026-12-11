/** Permisos sobre un perfil. */
export const PROFILE_ROLES = ['owner', 'editor', 'viewer'] as const;
export type ProfileRole = (typeof PROFILE_ROLES)[number];

/** El lector solo puede consultar; el dueño y el editor pueden cambiar datos. */
export function canWrite(role: ProfileRole): boolean {
  return role !== 'viewer';
}

export function toRole(value: string): ProfileRole | null {
  return (PROFILE_ROLES as readonly string[]).includes(value)
    ? (value as ProfileRole)
    : null;
}
