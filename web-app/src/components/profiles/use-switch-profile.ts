'use client';

import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { LAYER_KEY } from '@/lib/close-on-back';
import { profileSwitchUrl } from '@/lib/profile-switch';
import { useCurrentProfile } from './profile-context';

/** Cambiar de perfil: lo mismo desde el desplegable del ordenador y la hoja del móvil. */
export function useSwitchProfile() {
  const locale = useLocale();
  const router = useRouter();
  const profile = useCurrentProfile();

  return (id: string) => {
    if (id === profile?.id) return;
    const url = profileSwitchUrl(locale, id, window.location.search);
    // Desde la hoja del móvil: su entrada en el historial pasa a ser la del perfil nuevo (se le
    // quita la marca, o al cerrarse haría un «atrás» y cancelaría el cambio).
    if (window.history.state?.[LAYER_KEY]) {
      const state = { ...window.history.state };
      delete state[LAYER_KEY];
      window.history.replaceState(state, '');
      router.replace(url);
      return;
    }
    router.push(url);
  };
}
