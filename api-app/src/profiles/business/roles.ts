/** Permisos sobre un perfil; qué puede hacer cada uno está en permissions/abilities.ts. */
export const PROFILE_ROLES = ['owner', 'editor', 'viewer'] as const;
export type ProfileRole = (typeof PROFILE_ROLES)[number];

export function toRole(value: string): ProfileRole | null {
  return (PROFILE_ROLES as readonly string[]).includes(value)
    ? (value as ProfileRole)
    : null;
}
