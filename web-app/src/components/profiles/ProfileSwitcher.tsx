'use client';

import { useTranslations } from 'next-intl';
import { UserRound } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCurrentProfile, useProfiles } from './profile-context';
import { useSwitchProfile } from './use-switch-profile';

/** Desplegable del perfil abierto (barra lateral del ordenador); solo con más de uno. */
export function ProfileSwitcher() {
  const t = useTranslations('Profiles');
  const change = useSwitchProfile();
  const profile = useCurrentProfile();
  const profiles = useProfiles();
  if (!profile || profiles.length < 2) return null;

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
