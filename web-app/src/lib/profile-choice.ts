/** Parámetro de la dirección con el perfil abierto (`/es?perfil=…`). */
export const PROFILE_PARAM = 'perfil';
/** Cookie con el último perfil abierto en este dispositivo (solo su id, sin datos). */
export const PROFILE_COOKIE = 'vitalai-profile';

/**
 * Perfil que se abre: el de la dirección si la cuenta tiene acceso; si no, el último usado;
 * si no, el primero. Undefined si la cuenta no tiene ninguno.
 */
export function chooseProfile<T extends { id: string }>(
  profiles: T[],
  requested: string | undefined,
  remembered: string | undefined,
): T | undefined {
  const find = (id: string | undefined) => (id ? profiles.find((p) => p.id === id) : undefined);
  return find(requested) ?? find(remembered) ?? profiles[0];
}

/**
 * Parámetro antiguo para abrir Ajustes en una pestaña (`/es?ajustes=account`). Ya no se
 * genera (ahora es `?seccion=ajustes&pestana=cuenta`); se acepta por los enlaces guardados.
 */
export const SETTINGS_PARAM = 'ajustes';

/** Lee `perfil` de los parámetros de búsqueda de una página. */
export function requestedProfile(searchParams: Record<string, string | string[] | undefined>): string | undefined {
  const value = searchParams[PROFILE_PARAM];
  return typeof value === 'string' && value ? value : undefined;
}
