import { getCurrentContext } from '@/lib/api';
import { defineAbility, type AppAbility, type Role } from '@/lib/permissions/abilities';
import { useCurrentProfile } from './profile-context';

/**
 * Permisos de la cuenta en un perfil donde tiene ese papel, con las mismas reglas que la API.
 * Solo sirve para mostrar u ocultar: quien decide de verdad es la API.
 */
export const abilityFor = (role: Role): AppAbility =>
  defineAbility({ id: getCurrentContext().userId ?? '', isAdmin: false }, role);

/** Permisos en el perfil abierto. Sin perfil (tests de componentes), como si fuera editora. */
export function useAbility(): AppAbility {
  return abilityFor(useCurrentProfile()?.role ?? 'editor');
}
