import { PROFILE_PARAM } from './profile-choice';
import { SECTION_PARAM, SETTINGS_TAB_PARAM } from './section';

/**
 * Dirección al cambiar de perfil: se mantiene la pantalla (y la pestaña de Ajustes). Si el
 * otro perfil no la tiene, se abre Registros.
 */
export function profileSwitchUrl(locale: string, profileId: string, search: string): string {
  const next = new URLSearchParams({ [PROFILE_PARAM]: profileId });
  const current = new URLSearchParams(search);
  for (const param of [SECTION_PARAM, SETTINGS_TAB_PARAM]) {
    const value = current.get(param);
    if (value) next.set(param, value);
  }
  return `/${locale}?${next.toString()}`;
}
