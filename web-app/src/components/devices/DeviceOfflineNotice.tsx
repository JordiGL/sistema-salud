'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Router } from 'lucide-react';
import { useHasModule } from '@/components/modules-provider';
import { useCurrentProfile } from '@/components/profiles/profile-context';
import { deviceApi, type Device } from '@/lib/api';
import { ago, isOffline } from './last-seen';

/** Aviso en Registros si una base del perfil lleva más de un día sin conectarse. */
export function DeviceOfflineNotice() {
  const t = useTranslations('Devices');
  const locale = useLocale();
  const enabled = useHasModule('devices');
  const profileId = useCurrentProfile()?.id;
  const [offline, setOffline] = useState<{ profileId: string; devices: Device[] } | null>(null);

  useEffect(() => {
    if (!enabled || !profileId) return;
    deviceApi
      .list()
      .then((devices) => setOffline({ profileId, devices: devices.filter((d) => isOffline(d.lastSeenAt)) }))
      // Es solo un aviso: sin conexión no se muestra.
      .catch(() => {});
  }, [enabled, profileId]);

  if (!offline || offline.profileId !== profileId || offline.devices.length === 0) return null;
  return (
    <div role="alert" className="mb-6 space-y-1 rounded-xl border border-border bg-card p-4 text-sm animate-in fade-in duration-200">
      {offline.devices.map((device) => (
        <p key={device.id} className="flex items-center gap-2">
          <Router size={16} aria-hidden className="shrink-0 text-metric-alert" />
          {t('offline', { name: device.name, when: ago(device.lastSeenAt!, locale) })}
        </p>
      ))}
    </div>
  );
}
