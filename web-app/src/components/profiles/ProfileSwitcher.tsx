'use client';

import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { UserRound } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PROFILE_PARAM } from '@/lib/profile-choice';
import { useCurrentProfile, useProfiles } from './profile-context';

/** Selector del perfil abierto; solo si la cuenta tiene más de uno. */
export function ProfileSwitcher({ onSwitch }: { onSwitch?: () => void }) {
  const t = useTranslations('Profiles');
  const locale = useLocale();
  const router = useRouter();
  const profile = useCurrentProfile();
  const profiles = useProfiles();
  if (!profile || profiles.length < 2) return null;

  const change = (id: string) => {
    if (id === profile.id) return;
    onSwitch?.();
    router.push(`/${locale}?${PROFILE_PARAM}=${encodeURIComponent(id)}`);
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
