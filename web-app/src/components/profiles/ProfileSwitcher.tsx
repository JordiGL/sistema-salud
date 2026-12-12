'use client';

import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { UserRound } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PROFILE_PARAM } from '@/lib/profile-choice';
import { KEEP_MENU_KEY, LAYER_KEY } from '@/lib/close-on-back';
import { SECTION_PARAM, SETTINGS_TAB_PARAM } from '@/lib/section';
import { useCurrentProfile, useProfiles } from './profile-context';

/** Selector del perfil abierto; solo si la cuenta tiene más de uno. */
export function ProfileSwitcher() {
  const t = useTranslations('Profiles');
  const locale = useLocale();
  const router = useRouter();
  const profile = useCurrentProfile();
  const profiles = useProfiles();
  if (!profile || profiles.length < 2) return null;

  const change = (id: string) => {
    if (id === profile.id) return;
    // Se mantiene la pantalla (y la pestaña de Ajustes): si el otro perfil no la tiene, se abre Registros.
    const next = new URLSearchParams({ [PROFILE_PARAM]: id });
    const current = new URLSearchParams(window.location.search);
    for (const param of [SECTION_PARAM, SETTINGS_TAB_PARAM]) {
      const value = current.get(param);
      if (value) next.set(param, value);
    }
    const url = `/${locale}?${next.toString()}`;
    // Desde el menú del móvil: la entrada del menú pasa a ser la del perfil nuevo (se le quita
    // la marca, o al desmontarse el menú haría un «atrás» y cancelaría el cambio). La pantalla
    // se vuelve a montar con el perfil nuevo: el menú se queda abierto y se reabre.
    if (window.history.state?.[LAYER_KEY]) {
      const state = { ...window.history.state };
      delete state[LAYER_KEY];
      window.history.replaceState(state, '');
      sessionStorage.setItem(KEEP_MENU_KEY, '1');
      router.replace(url);
      return;
    }
    router.push(url);
  };

  return (
    <Select value={profile.id} onValueChange={change}>
      <SelectTrigger className="h-10 w-full gap-2 font-medium" aria-label={t('switch')}>
        <UserRound size={16} className="shrink-0 text-muted-foreground" />
        <span className="flex-1 min-w-0 truncate text-left">
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent>
        {profiles.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
