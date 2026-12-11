'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { UserRound } from 'lucide-react';
import { profilesApi } from '@/lib/api';
import type { Profile } from '@/types/profile';
import { Switch } from '@/components/ui/switch';
import { useProfiles } from '@/components/profiles/profile-context';

type Prefs = { alerts: boolean; reminders: boolean };

type Kind = 'alerts' | 'reminders';
const KINDS: Kind[] = ['alerts', 'reminders'];

/**
 * De qué perfiles recibe avisos esta cuenta. Al recibir acceso a un perfil están
 * desactivados: compartir un perfil no llena de notificaciones el móvil de nadie.
 */
export function ProfileAlertsSettings() {
  const t = useTranslations('ProfileAlerts');
  // Los perfiles los carga el servidor (se refrescan al crear o dejar uno); aquí solo
  // los cambios hechos desde que se cargaron.
  const [changes, setChanges] = useState<Record<string, Prefs>>({});
  const profiles = useProfiles().map((p) => ({ ...p, ...changes[p.id] }));

  async function toggle(profile: Profile, kind: Kind) {
    const next = { alerts: profile.alerts, reminders: profile.reminders, [kind]: !profile[kind] };
    const update = (values: Prefs) => setChanges((all) => ({ ...all, [profile.id]: values }));
    update(next);
    try {
      update(await profilesApi.setAlerts(profile.id, next));
    } catch {
      update({ alerts: profile.alerts, reminders: profile.reminders });
      toast.error(t('error'));
    }
  }

  return (
    <div className="p-5 space-y-4">
      <div>
        <h3 className="font-semibold">{t('title')}</h3>
        <p className="text-sm text-muted-foreground">{t('hint')}</p>
      </div>
      {profiles.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {profiles.map((profile) => (
            <li key={profile.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3">
              <p className="flex items-center gap-2 flex-1 min-w-32 font-medium">
                <UserRound size={16} className="text-muted-foreground shrink-0" />
                <span className="truncate">{profile.name}</span>
              </p>
              {KINDS.map((kind) => (
                <label key={kind} className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={profile[kind]}
                    onCheckedChange={() => toggle(profile, kind)}
                    aria-label={t(`${kind}Of`, { name: profile.name })}
                  />
                  {t(kind)}
                </label>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
