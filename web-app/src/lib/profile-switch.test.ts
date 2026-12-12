import { describe, expect, it } from 'vitest';
import { PROFILE_PARAM } from './profile-choice';
import { profileSwitchUrl } from './profile-switch';
import { SECTION_PARAM, SETTINGS_TAB_PARAM } from './section';

describe('profileSwitchUrl', () => {
  it('cambia el perfil y mantiene la pantalla y la pestaña de Ajustes, sin lo demás', () => {
    const search = `?${PROFILE_PARAM}=p1&${SECTION_PARAM}=ajustes&${SETTINGS_TAB_PARAM}=perfiles&nuevo=1`;
    expect(profileSwitchUrl('es', 'p2', search)).toBe(
      `/es?${PROFILE_PARAM}=p2&${SECTION_PARAM}=ajustes&${SETTINGS_TAB_PARAM}=perfiles`,
    );
  });

  it('desde Registros solo lleva el perfil', () => {
    expect(profileSwitchUrl('ca', 'p2', '')).toBe(`/ca?${PROFILE_PARAM}=p2`);
  });
});
