'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertTriangle, DatabaseBackup } from 'lucide-react';
import { adminApi, type BackupStatus } from '@/lib/api';
import { APP_TIME_ZONE } from '@/config/time';
import { SettingsCard } from '@/components/settings/settings-card';

/** Ajustes → Cuenta (solo administradores): cuándo se hizo la última copia y si falta alguna. */
export function BackupCard() {
  const t = useTranslations('Backup');
  const locale = useLocale();
  const [status, setStatus] = useState<BackupStatus | null>(null);

  useEffect(() => {
    adminApi.backup().then(setStatus).catch(() => setStatus(null));
  }, []);

  if (!status) return null;

  return (
    <SettingsCard
      icon={<DatabaseBackup size={18} />}
      title={t('title')}
      description={
        status.lastAt
          ? t('last', {
              date: new Date(status.lastAt).toLocaleString(locale, { timeZone: APP_TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' }),
            })
          : t('none')
      }
    >
      {status.late && status.lastAt && (
        <p className="flex items-start gap-1.5 text-sm font-medium text-metric-warning">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
          {t('late')}
        </p>
      )}
    </SettingsCard>
  );
}
