'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { KeyRound } from 'lucide-react';
import { meApi, type Me } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { AdminAccounts } from './AdminAccounts';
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

  return (
    <section className="divide-y divide-border">
      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('changePassword')}</h3>
          <p className="text-sm text-muted-foreground">
            {me ? t('signedInAs', { email: me.email }) : t('changePasswordHint')}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/${locale}/cambiar-contrasena`}>
            <KeyRound size={16} /> {t('save')}
          </Link>
        </Button>
      </div>
      {me && <PasskeySettings userId={me.id} />}
      {me && defineAbility(me, null).can('read', 'Account') && (
        <div className="p-5">
          <AdminAccounts myId={me.id} />
        </div>
      )}
    </section>
  );
}
