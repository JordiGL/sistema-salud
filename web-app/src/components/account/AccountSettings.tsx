'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { KeyRound } from 'lucide-react';
import { meApi, type Me } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { AdminAccounts } from './AdminAccounts';
import { BackupCard } from './BackupCard';
import { SettingsCard, SettingsColumn, SettingsGrid } from '@/components/settings/settings-card';
import { PasskeySettings } from './PasskeySettings';
import { defineAbility } from '@/lib/permissions/abilities';

/** Ajustes → Cuenta: la propia cuenta, ir a cambiar la contraseña y, si es administradora, las cuentas. */
export function AccountSettings() {
  const t = useTranslations('Account');
  const locale = useLocale();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    meApi.get().then(setMe).catch(() => setMe(null));
  }, []);

  const isAdmin = me !== null && defineAbility(me, null).can('read', 'Account');

  return (
    <SettingsGrid>
      <SettingsColumn>
        <SettingsCard
          icon={<KeyRound size={18} />}
          title={t('changePassword')}
          description={me ? t('signedInAs', { email: me.email }) : t('changePasswordHint')}
          action={
            <Button asChild variant="outline">
              <Link href={`/${locale}/cambiar-contrasena`}>{t('save')}</Link>
            </Button>
          }
        />
        {me && <PasskeySettings userId={me.id} />}
        {isAdmin && <BackupCard />}
      </SettingsColumn>
      {isAdmin && (
        <SettingsColumn>
          <AdminAccounts myId={me.id} />
        </SettingsColumn>
      )}
    </SettingsGrid>
  );
}
