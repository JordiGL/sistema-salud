'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { UserRound, Users } from 'lucide-react';
import { profilesApi } from '@/lib/api';
import type { Profile } from '@/types/profile';
import { SettingsCard } from './settings-card';
import { Switch } from '@/components/ui/switch';
import { useProfiles } from '@/components/profiles/profile-context';

type Prefs = { alerts: boolean; reminders: boolean };

type Kind = 'alerts' | 'reminders';
const KINDS: Kind[] = ['alerts', 'reminders'];

/**
 * De qué perfiles recibe avisos esta cuenta. Al recibir acceso a un perfil están
 * desactivados: compartir un perfil no llena de notificaciones el móvil de nadie.
 */
/** Nombre y una columna fija por tipo de aviso: los interruptores quedan alineados entre filas. */
const ROW = 'grid grid-cols-[minmax(0,1fr)_4.5rem_5.25rem] items-center gap-x-2 px-3';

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
    <SettingsCard icon={<Users size={18} />} title={t('title')} description={t('hint')}>
      {profiles.length > 0 && (
        // Una columna por tipo de aviso, con su nombre una sola vez arriba: cada perfil, una fila.
        <div className="divide-y divide-border rounded-xl border border-border">
          <div aria-hidden className={`${ROW} pb-2 pt-3 text-center text-xs font-medium leading-tight text-muted-foreground`}>
            <span />
            {KINDS.map((kind) => <span key={kind}>{t(kind)}</span>)}
          </div>
          {profiles.map((profile) => (
            <div key={profile.id} className={`${ROW} py-3`}>
              <p className="flex min-w-0 items-center gap-2 font-medium">
                <UserRound size={16} className="shrink-0 text-muted-foreground" />
                <span className="truncate">{profile.name}</span>
              </p>
              {KINDS.map((kind) => (
                <span key={kind} className="flex justify-center">
                  <Switch
                    checked={profile[kind]}
                    onCheckedChange={() => toggle(profile, kind)}
                    aria-label={t(`${kind}Of`, { name: profile.name })}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
    </SettingsCard>
  );
}
